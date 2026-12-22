import type { ReactNode } from 'react';
import { CloseIcon } from './icons';
import styles from './PanelShell.module.css';

interface PanelShellProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function PanelShell({ title, onClose, children, footer }: PanelShellProps) {
  return (
    <aside className={styles.panel} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label={`Cerrar ${title.toLowerCase()}`}
          title="Cerrar"
        >
          <CloseIcon size={15} />
        </button>
      </header>
      <div className={styles.body}>{children}</div>
      {footer ? <footer className={styles.footer}>{footer}</footer> : null}
    </aside>
  );
}
