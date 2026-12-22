import type { BookmarkImportResult } from '@shared';
import type { BookmarkManager } from './bookmark-manager';

const MAX_LINKS = 5_000;
const MAX_TEXT_LENGTH = 2_048;

function decodeCodePoint(value: number, fallback: string): string {
  if (!Number.isFinite(value) || value < 0 || value > 0x10ffff) return fallback;
  try {
    return String.fromCodePoint(value);
  } catch {
    return fallback;
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) =>
      decodeCodePoint(Number.parseInt(hex, 16), ''),
    )
    .replace(/&#(\d+);/g, (_match, decimal: string) =>
      decodeCodePoint(Number(decimal), ''),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cleanText(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

/**
 * Importa el formato HTML de favoritos (Netscape) usado por Chrome, Firefox,
 * Edge, Brave, etc. Las carpetas se aplanan al modelo actual de MADA: cada
 * carpeta anidada se conserva como carpeta propia.
 */
export function importBookmarksHtml(
  html: string,
  bookmarks: BookmarkManager,
): BookmarkImportResult {
  const tokenPattern =
    /<dl\b[^>]*>|<\/dl>|<h3\b[^>]*>([\s\S]*?)<\/h3>|<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  const folderStack: Array<string | null> = [null];
  const folderIds = new Map<string, number>();
  for (const folder of bookmarks.listFolders()) {
    folderIds.set(folder.name.toLowerCase(), folder.id);
  }

  const before = bookmarks.count();
  let pendingFolder: string | null = null;
  let folders = 0;
  let skipped = 0;
  let links = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(html)) !== null) {
    const token = match[0];

    if (/^<dl/i.test(token)) {
      folderStack.push(pendingFolder);
      pendingFolder = null;
      continue;
    }
    if (/^<\/dl/i.test(token)) {
      if (folderStack.length > 1) folderStack.pop();
      continue;
    }
    if (/^<h3/i.test(token)) {
      pendingFolder = cleanText(match[1] ?? '');
      continue;
    }

    if (links >= MAX_LINKS) {
      skipped += 1;
      continue;
    }
    links += 1;

    const url = decodeEntities((match[2] ?? match[3] ?? match[4] ?? '').trim());
    const title = cleanText(match[5] ?? '');
    if (!url) {
      skipped += 1;
      continue;
    }

    const folderNames = folderStack.filter((name): name is string => Boolean(name));
    const folderName = folderNames[folderNames.length - 1];
    let folderId: number | null = null;
    if (folderName) {
      const key = folderName.toLowerCase();
      let id = folderIds.get(key);
      if (id === undefined) {
        id = bookmarks.createFolder(folderName).id;
        folderIds.set(key, id);
        folders += 1;
      }
      folderId = id;
    }

    try {
      bookmarks.add(url, title || url, folderId);
    } catch {
      skipped += 1;
    }
  }

  return {
    imported: Math.max(0, bookmarks.count() - before),
    skipped,
    folders,
  };
}
