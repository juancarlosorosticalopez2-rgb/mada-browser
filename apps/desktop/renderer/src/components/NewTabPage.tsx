import { useState } from 'react';
import logo from '../assets/mada-logo-white.png';
import { ArrowRightIcon, SearchIcon } from './icons';
import styles from './NewTabPage.module.css';

interface NewTabPageProps {
  onNavigate: (value: string) => void;
  isPrivate?: boolean;
}

export function NewTabPage({ onNavigate, isPrivate = false }: NewTabPageProps) {
  const [value, setValue] = useState('');

  const submit = (): void => {
    const trimmed = value.trim();
    if (trimmed) onNavigate(trimmed);
  };

  return (
    <section className={styles.page} aria-label="Nueva pestaña">
      <div className={styles.inner}>
        <div className={styles.mark}>
          <img className={styles.logo} src={logo} alt="MADA" width={300} height={300} />
        </div>
        <p className={styles.tagline}>Navega sin ruido.</p>

        <form
          className={styles.search}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <SearchIcon size={19} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Busca o escribe una dirección"
            aria-label="Buscar o navegar"
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className={styles.searchButton} aria-label="Ir">
            <ArrowRightIcon size={19} />
          </button>
        </form>

        <p className={styles.hint}>
          <kbd>Enter</kbd> para navegar · <kbd>Ctrl</kbd>+<kbd>L</kbd> para la barra de direcciones
        </p>
        {isPrivate ? (
          <p className={styles.privateNotice}>
            Ventana privada: al cerrarla se descartan sus cookies y su historial.
          </p>
        ) : null}
      </div>
    </section>
  );
}
