import { useEffect, useState } from 'react';
import type { CredentialSummary } from '@shared';
import styles from './SettingsPanel.module.css';

interface CredentialsSectionProps {
  currentUrl: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function CredentialsSection({ currentUrl }: CredentialsSectionProps) {
  const [items, setItems] = useState<CredentialSummary[]>([]);
  const [origin, setOrigin] = useState(currentUrl);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = (): void => {
    void window.mada
      .listCredentials()
      .then(setItems)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(load, []);

  const save = (): void => {
    if (!origin.trim() || !username.trim() || !password) {
      setError('Completa origen, usuario y contraseña');
      return;
    }
    void window.mada
      .saveCredential({ origin: origin.trim(), username: username.trim(), password })
      .then(() => {
        setPassword('');
        setMessage('Credencial guardada cifrada.');
        setError(null);
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const copy = (id: number): void => {
    void window.mada
      .copyCredentialPassword(id)
      .then((ok) =>
        setMessage(
          ok
            ? 'Contraseña copiada al portapapeles.'
            : 'No se pudo descifrar la contraseña.',
        ),
      )
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const remove = (id: number): void => {
    if (!window.confirm('¿Eliminar esta credencial guardada?')) return;
    void window.mada
      .deleteCredential(id)
      .then(load)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>Contraseñas</h3>
      <p className={styles.help}>
        Se guardan cifradas y sólo se copian al portapapeles desde el proceso principal. El
        autocompletado en páginas llegará más adelante.
      </p>

      <input
        className={styles.input}
        value={origin}
        onChange={(event) => setOrigin(event.target.value)}
        placeholder="https://sitio.com"
        aria-label="Origen de la credencial"
        spellCheck={false}
      />
      <input
        className={styles.input}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        placeholder="Usuario"
        aria-label="Usuario de la credencial"
        autoComplete="off"
      />
      <input
        className={styles.input}
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Contraseña"
        aria-label="Contraseña de la credencial"
        autoComplete="new-password"
      />
      <button type="button" className={styles.primary} onClick={save}>
        Guardar credencial
      </button>

      {items.length > 0 ? (
        <ul className={styles.compactList}>
          {items.map((item) => (
            <li key={item.id} className={styles.compactItem}>
              <span className={styles.compactMain} title={item.origin}>
                {item.origin}
              </span>
              <span className={styles.compactMeta}>{item.username}</span>
              <button type="button" className={styles.miniButton} onClick={() => copy(item.id)}>
                Copiar
              </button>
              <button type="button" className={styles.miniButton} onClick={() => remove(item.id)}>
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p className={styles.error}>{error}</p> : null}
      {message ? <p className={styles.message}>{message}</p> : null}
    </section>
  );
}
