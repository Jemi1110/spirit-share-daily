import type { SimpleEpubBook } from './simpleEpubReader';

// The text of the last books, kept on the device: opening them again doesn't download or read the file.
// The app still asks the server for the document first, so it needs access to it.
const CACHE_NAME = 'strahan-books';
const MAX_BOOKS = 6;

// Change it when the reader gives a different result for the same file
const FORMAT = 1;

interface SavedBook {
  format: number;
  version: string;
  book: SimpleEpubBook;
}

const getKey = (documentId: string) => `/saved-books/${encodeURIComponent(documentId)}`;

// Without https, or in some private windows, there's no cache: the book is just downloaded
const openCache = () => ('caches' in window ? caches.open(CACHE_NAME) : Promise.reject(new Error('No cache')));

/** `version` is when the document last changed */
export const getSavedBook = async (documentId: string, version: string): Promise<SimpleEpubBook | null> => {
  try {
    const response = await (await openCache()).match(getKey(documentId));
    const saved = await response?.json() as SavedBook | undefined;
    return saved?.format === FORMAT && saved.version === version ? saved.book : null;
  } catch {
    return null;
  }
};

export const saveBook = async (documentId: string, version: string, book: SimpleEpubBook) => {
  try {
    const cache = await openCache();
    const saved: SavedBook = { format: FORMAT, version, book };
    await cache.delete(getKey(documentId)); // So it goes last
    await cache.put(getKey(documentId), new Response(JSON.stringify(saved)));
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, -MAX_BOOKS).map(key => cache.delete(key)));
  } catch {
    // No space left: it will be downloaded again
  }
};

/** They belong to the account that opened them */
export const clearSavedBooks = async () => {
  try {
    if ('caches' in window) await caches.delete(CACHE_NAME);
  } catch {
    // Nothing was saved
  }
};
