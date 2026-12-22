export type OllamaErrorCode =
  | 'invalid-endpoint'
  | 'invalid-model'
  | 'invalid-prompt'
  | 'network'
  | 'timeout'
  | 'http'
  | 'invalid-response';

interface OllamaErrorOptions {
  status?: number;
  cause?: unknown;
}

/**
 * Error tipado del cliente local. El `code` permite que la interfaz (o una
 * prueba) distinga un fallo de red de un timeout, de una respuesta HTTP mala
 * o de una respuesta con forma inválida sin depender del texto del mensaje.
 */
export class OllamaError extends Error {
  readonly code: OllamaErrorCode;
  readonly status?: number;

  constructor(code: OllamaErrorCode, message: string, options: OllamaErrorOptions = {}) {
    super(message);
    this.name = 'OllamaError';
    this.code = code;
    if (options.status !== undefined) this.status = options.status;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}
