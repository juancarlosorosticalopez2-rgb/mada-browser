import { useEffect, useState } from 'react';
import { DEFAULT_OLLAMA_URL, type LibraryEntry } from '@shared';
import { PanelShell } from './PanelShell';
import { SparklesIcon } from './icons';
import styles from './AiPanel.module.css';

interface AiPanelProps {
  onClose: () => void;
  canUseActivePage: boolean;
}

type BusyKind = 'save' | 'models' | 'summarize' | 'analyze' | 'compare';

const BUSY_LABELS: Record<BusyKind, string> = {
  save: 'Guardando ajustes…',
  models: 'Consultando modelos en Ollama…',
  summarize: 'Resumiendo la página…',
  analyze: 'Analizando el documento…',
  compare: 'Comparando las fuentes…',
};

/**
 * Extrae el mensaje útil de un error IPC de Electron
 * (`Error invoking remote method 'canal': OllamaError: detalle`).
 */
function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : 'Error inesperado';
  const marker = "': ";
  const index = raw.indexOf(marker);
  const detail = index >= 0 ? raw.slice(index + marker.length) : raw;
  return detail.replace(/^[A-Za-z]*Error:\s*/, '') || 'Error inesperado';
}

export function AiPanel({ onClose, canUseActivePage }: AiPanelProps) {
  const [ollamaUrl, setOllamaUrl] = useState(DEFAULT_OLLAMA_URL);
  const [model, setModel] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [analyzeId, setAnalyzeId] = useState('');
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([window.mada.getAiSettings(), window.mada.getLibraryEntries()])
      .then(([ai, libraryEntries]) => {
        setOllamaUrl(ai.ollamaUrl);
        setModel(ai.model);
        if (ai.model) setModels([ai.model]);
        setEntries(libraryEntries);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  const persistSettings = (): Promise<void> =>
    window.mada.updateAiSettings({ ollamaUrl, model });

  const run = (kind: BusyKind, task: () => Promise<void>): void => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    setResult(null);
    void task()
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setBusy(null));
  };

  const saveSettings = (): void => {
    run('save', async () => {
      await persistSettings();
      setNotice('Ajustes de IA guardados.');
    });
  };

  const listModels = (): void => {
    run('models', async () => {
      await persistSettings();
      const names = await window.mada.listAiModels();
      setModels(names);
      setModel((current) => (current && names.includes(current) ? current : (names[0] ?? '')));
      setNotice(
        names.length === 0
          ? 'Ollama no tiene modelos instalados.'
          : `${names.length} ${names.length === 1 ? 'modelo disponible' : 'modelos disponibles'}.`,
      );
    });
  };

  const summarize = (): void => {
    run('summarize', async () => {
      await persistSettings();
      setResult(await window.mada.summarizeActivePage());
    });
  };

  const analyze = (): void => {
    const id = Number(analyzeId);
    if (!Number.isInteger(id) || id <= 0) {
      setError('Elige una página guardada para analizar.');
      return;
    }
    run('analyze', async () => {
      await persistSettings();
      setResult(await window.mada.analyzeLibraryPage(id));
    });
  };

  const compare = (): void => {
    const first = Number(firstId);
    const second = Number(secondId);
    if (
      !Number.isInteger(first) ||
      first <= 0 ||
      !Number.isInteger(second) ||
      second <= 0 ||
      first === second
    ) {
      setError('Elige dos páginas guardadas distintas.');
      return;
    }
    run('compare', async () => {
      await persistSettings();
      setResult(await window.mada.compareLibraryPages(first, second));
    });
  };

  const busyAny = busy !== null;
  const modelOptions = model && !models.includes(model) ? [model, ...models] : models;

  return (
    <PanelShell title="IA local" onClose={onClose}>
      <p className={styles.notice} role="note">
        <SparklesIcon size={14} />
        <span>
          IA local opcional. Navegar nunca depende de ella: si Ollama no está disponible, sólo
          falla la consulta que pidas.
        </span>
      </p>

      <section className={styles.section}>
        <h3 className={styles.heading}>Conexión</h3>
        <label className={styles.label} htmlFor="ai-ollama-url">
          URL de Ollama
        </label>
        <input
          id="ai-ollama-url"
          className={styles.input}
          value={ollamaUrl}
          onChange={(event) => setOllamaUrl(event.target.value)}
          placeholder={DEFAULT_OLLAMA_URL}
          aria-label="URL de Ollama"
          spellCheck={false}
        />
        <p className={styles.help}>
          Sólo se admite loopback HTTP: 127.0.0.1, localhost o ::1. Por defecto,{' '}
          {DEFAULT_OLLAMA_URL}.
        </p>

        <label className={styles.label} htmlFor="ai-ollama-model">
          Modelo de Ollama
        </label>
        <select
          id="ai-ollama-model"
          className={styles.select}
          value={model}
          onChange={(event) => setModel(event.target.value)}
          aria-label="Modelo de Ollama"
        >
          <option value="">Elige un modelo…</option>
          {modelOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={saveSettings} disabled={busyAny}>
            Guardar ajustes
          </button>
          <button type="button" className={styles.secondary} onClick={listModels} disabled={busyAny}>
            Listar modelos
          </button>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Resumir la página activa</h3>
        <p className={styles.help}>
          Se lee el texto visible de la página en el proceso principal y se envía a Ollama.
        </p>
        <button
          type="button"
          className={styles.primary}
          onClick={summarize}
          disabled={!canUseActivePage || busyAny}
        >
          Resumir página activa
        </button>
        {!canUseActivePage ? (
          <p className={styles.help}>Abre una página web para poder resumirla.</p>
        ) : null}
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Analizar una página guardada</h3>
        <select
          className={styles.select}
          value={analyzeId}
          onChange={(event) => setAnalyzeId(event.target.value)}
          aria-label="Página guardada para analizar"
        >
          <option value="">Elige una página…</option>
          {entries.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.secondary}
          onClick={analyze}
          disabled={busyAny || entries.length === 0}
        >
          Analizar página
        </button>
        {entries.length === 0 ? (
          <p className={styles.help}>Guarda páginas desde la biblioteca para analizarlas aquí.</p>
        ) : null}
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Comparar dos fuentes</h3>
        <select
          className={styles.select}
          value={firstId}
          onChange={(event) => setFirstId(event.target.value)}
          aria-label="Primera fuente"
        >
          <option value="">Primera fuente…</option>
          {entries.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.title}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={secondId}
          onChange={(event) => setSecondId(event.target.value)}
          aria-label="Segunda fuente"
        >
          <option value="">Segunda fuente…</option>
          {entries.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.secondary}
          onClick={compare}
          disabled={busyAny || entries.length < 2}
        >
          Comparar fuentes
        </button>
        {entries.length < 2 ? (
          <p className={styles.help}>Necesitas al menos dos páginas guardadas distintas.</p>
        ) : null}
      </section>

      {busy ? (
        <p className={styles.loading} role="status">
          {BUSY_LABELS[busy]}
        </p>
      ) : null}
      {notice ? (
        <p className={styles.noticeMessage} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <section className={styles.result} aria-label="Respuesta de la IA">
          <h3 className={styles.resultHeading}>Respuesta</h3>
          <pre className={styles.resultText}>{result}</pre>
        </section>
      ) : null}
    </PanelShell>
  );
}
