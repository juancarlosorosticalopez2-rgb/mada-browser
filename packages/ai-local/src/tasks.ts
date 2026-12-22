import { OllamaError } from './errors';
import type { OllamaClient } from './ollama-client';
import {
  buildComparisonPrompt,
  buildDocumentAnalysisPrompt,
  buildSummaryPrompt,
  cleanText,
} from './prompt';

function requireText(text: string, message: string): void {
  if (cleanText(text).length === 0) throw new OllamaError('invalid-prompt', message);
}

/** Caso de uso: resumen del texto de una página. */
export async function summarizeText(client: OllamaClient, text: string): Promise<string> {
  requireText(text, 'No hay texto que resumir.');
  return client.generate(buildSummaryPrompt(text));
}

/** Caso de uso: análisis de un documento guardado. */
export async function analyzeDocument(client: OllamaClient, text: string): Promise<string> {
  requireText(text, 'No hay texto que analizar.');
  return client.generate(buildDocumentAnalysisPrompt(text));
}

/** Caso de uso: comparación de dos fuentes. */
export async function compareSources(
  client: OllamaClient,
  first: string,
  second: string,
): Promise<string> {
  requireText(first, 'La primera fuente está vacía.');
  requireText(second, 'La segunda fuente está vacía.');
  return client.generate(buildComparisonPrompt(first, second));
}
