import type { BrowserError } from '@shared';
import { AlertTriangleIcon } from './icons';
import styles from './ErrorPage.module.css';

interface ErrorPageProps {
  error: BrowserError;
  onRetry: () => void;
  onHome: () => void;
}

const FRIENDLY_MESSAGES: Record<number, string> = {
  [-102]: 'El servidor rechazó la conexión. Puede estar caído o el puerto no ser el correcto.',
  [-105]: 'No se encontró el servidor. Revisa la dirección o tu conexión a Internet.',
  [-106]: 'Parece que no hay conexión a Internet.',
  [-118]: 'El servidor tardó demasiado en responder.',
  [-200]: 'El certificado de seguridad del sitio no coincide con su dirección.',
  [-201]: 'El certificado de seguridad del sitio ha caducado o todavía no es válido.',
  [-202]: 'El certificado del sitio fue emitido por una autoridad no reconocida.',
  [-207]: 'El certificado de seguridad del sitio no es válido.',
  [-501]: 'La respuesta del servidor no es válida.',
};

function friendlyMessage(error: BrowserError): string {
  return (
    FRIENDLY_MESSAGES[error.code] ??
    'La página no pudo cargarse. Comprueba la dirección e inténtalo de nuevo.'
  );
}

export function ErrorPage({ error, onRetry, onHome }: ErrorPageProps) {
  return (
    <section className={styles.page} aria-label="Error de navegación">
      <div className={styles.inner}>
        <div className={styles.icon}>
          <AlertTriangleIcon size={44} />
        </div>
        <h1 className={styles.title}>No se pudo cargar la página</h1>
        <p className={styles.message}>{friendlyMessage(error)}</p>
        {error.url ? <code className={styles.url}>{error.url}</code> : null}
        <p className={styles.details}>
          Código {error.code} · {error.description}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onRetry}>
            Reintentar
          </button>
          <button type="button" className={styles.secondary} onClick={onHome}>
            Ir al inicio
          </button>
        </div>
      </div>
    </section>
  );
}
