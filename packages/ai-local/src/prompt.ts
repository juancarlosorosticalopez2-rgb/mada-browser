/**
 * Límite duro del prompt que se envía a Ollama. Mantiene la petición acotada
 * aunque la página o el documento guardado sean mucho más grandes.
 */
export const MAX_PROMPT_LENGTH = 20_000;

const TRUNCATION_MARKER = '\n\n[Texto truncado por longitud]';

/**
 * Limpia texto no confiable antes de construir un prompt: normaliza saltos de
 * línea, elimina caracteres de control y colapsa espacios y líneas en blanco
 * repetidos. No interpreta HTML ni Markdown: el texto sigue siendo texto.
 */
export function cleanText(input: string): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Recorta texto a un máximo, dejando un marcador visible si se truncó. */
export function truncateText(text: string, maxLength: number): string {
  if (maxLength <= 0) return '';
  if (text.length <= maxLength) return text;
  if (maxLength <= TRUNCATION_MARKER.length) return text.slice(0, maxLength);
  return text.slice(0, maxLength - TRUNCATION_MARKER.length) + TRUNCATION_MARKER;
}

function fitPrompt(instruction: string, body: string): string {
  const budget = Math.max(0, MAX_PROMPT_LENGTH - instruction.length - 2);
  return `${instruction}\n\n${truncateText(cleanText(body), budget)}`;
}

/** Prompt para resumir el texto de una página. */
export function buildSummaryPrompt(text: string): string {
  const instruction =
    'Resume el siguiente texto de una página web en español. Sé conciso (máximo 8 frases) y conserva nombres, cifras y datos importantes. No inventes información que no aparezca en el texto.';
  return fitPrompt(instruction, text);
}

/** Prompt para analizar en profundidad un documento guardado. */
export function buildDocumentAnalysisPrompt(text: string): string {
  const instruction =
    'Analiza el siguiente documento en español. Indica el tema principal, los puntos clave, la estructura, los datos relevantes y las posibles lagunas o ambigüedades. Cita sólo lo que aparezca en el documento; no inventes información.';
  return fitPrompt(instruction, text);
}

/** Prompt para comparar dos fuentes, cada una con la mitad del presupuesto. */
export function buildComparisonPrompt(first: string, second: string): string {
  const instruction =
    'Compara las dos fuentes en español. Señala coincidencias, diferencias, contradicciones y qué aporta cada una. Básate sólo en el contenido proporcionado; no inventes información.';
  const wrapper = `${instruction}\n\nFUENTE 1:\n\n\nFUENTE 2:\n`;
  const budget = Math.max(0, MAX_PROMPT_LENGTH - wrapper.length);
  const half = Math.floor(budget / 2);
  const sourceA = truncateText(cleanText(first), half);
  const sourceB = truncateText(cleanText(second), half);
  return `${instruction}\n\nFUENTE 1:\n${sourceA}\n\nFUENTE 2:\n${sourceB}`;
}
