import type { LibraryEntry } from '@/hooks/useLibrary';

export interface LibraryDocument {
  id: string;
  name: string;
  author: string;
  cover_url: string | null;
  file_type: string;
  is_bible: boolean;
  is_public: boolean;
  owner: { id: number; username: string };
  collaborators?: unknown[];
  description: string;
  /** In bytes */
  file_size: number;
  created_at: string;
}

export const SORTS = {
  recent: 'Leídos hace poco',
  added: 'Añadidos hace poco',
  title: 'Título',
  author: 'Autor',
  progress: 'Avance',
};
export type Sort = keyof typeof SORTS;

type Entries = Map<string, LibraryEntry> | undefined;

/** Files that aren't an EPUB are named after the file */
export const getTitle = ({ name }: Pick<LibraryDocument, 'name'>) => name.replace(/\.(epub|pdf|txt|json|xml)$/i, '');

export const canOpen = (book: LibraryDocument) => book.is_bible || ['epub', 'pdf'].includes(book.file_type);

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Whether the text has all the words, without minding accents or capitals */
export const includesWords = (text: string, search: string) => {
  const normalized = normalize(text);
  return normalize(search).split(/\s+/).every(word => normalized.includes(word));
};

/** By title or author */
export const matches = (book: LibraryDocument, search: string) => includesWords(`${getTitle(book)} ${book.author}`, search);

export const sortBooks = (books: LibraryDocument[], sort: Sort, entries: Entries) => {
  const lastRead = (book: LibraryDocument) => entries?.get(book.id)?.last_read_at || '';
  const percentage = (book: LibraryDocument) => entries?.get(book.id)?.percentage || 0;
  const byTitle = (a: LibraryDocument, b: LibraryDocument) => getTitle(a).localeCompare(getTitle(b), 'es', { numeric: true });
  const byAdded = (a: LibraryDocument, b: LibraryDocument) => b.created_at.localeCompare(a.created_at);

  const comparators: Record<Sort, (a: LibraryDocument, b: LibraryDocument) => number> = {
    recent: (a, b) => lastRead(b).localeCompare(lastRead(a)) || byAdded(a, b),
    added: byAdded,
    title: byTitle,
    // Books without an author go last
    author: (a, b) => Number(!a.author) - Number(!b.author) || a.author.localeCompare(b.author, 'es') || byTitle(a, b),
    progress: (a, b) => percentage(b) - percentage(a) || byTitle(a, b),
  };
  return [...books].sort(comparators[sort]);
};

/** The last book they opened and haven't finished */
export const getCurrentBook = (books: LibraryDocument[], entries: Entries) =>
  sortBooks(books, 'recent', entries).find(book => {
    const entry = entries?.get(book.id);
    return book.file_type === 'epub' && !book.is_bible && !!entry?.last_read_at && entry.status !== 'finished';
  });
