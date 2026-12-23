import { useEffect, useState } from 'react';
import { ApiError, documentAPI } from '@/services/api';
import { getSavedBook, saveBook } from '@/services/savedBooks';
import { simpleEpubReader, type SimpleChapter, type SimpleEpubBook } from '@/services/simpleEpubReader';

interface Person {
  id: number;
  username: string;
  avatar?: string | null;
}

export interface BookDocument {
  id: string;
  name: string;
  cover_url: string | null;
  file: string;
  file_type: string;
  updated_at: string;
  owner: Person;
  collaborators: Person[];
}

interface BookState {
  status: 'loading' | 'ready' | 'not-found' | 'unsupported' | 'error';
  document?: BookDocument;
  author?: string;
  /** Grows while the rest of the book loads in the background */
  chapters: SimpleChapter[];
  totalChapters: number;
  isComplete: boolean;
  /** Entries of the table of contents that lead to another part of the same chapter */
  sameChapter: Record<number, number>;
}

const initialState: BookState = { status: 'loading', chapters: [], totalChapters: 0, isComplete: false, sameChapter: {} };

/** Loads a document and reads its EPUB, chapter by chapter */
export const useBook = (documentId: string | undefined): BookState => {
  const [state, setState] = useState<BookState>(initialState);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const update = (changes: Partial<BookState>) => {
      if (!signal.aborted) setState(current => ({ ...current, ...changes }));
    };

    const load = async () => {
      setState(initialState);
      if (!documentId) return update({ status: 'not-found' });

      try {
        const document = await documentAPI.getById(documentId) as BookDocument;
        if (signal.aborted) return;
        if (document.file_type !== 'epub') return update({ status: 'unsupported', document });

        const show = (book: SimpleEpubBook, isComplete: boolean) => update({
          status: 'ready',
          document,
          author: book.author === 'Unknown Author' ? undefined : book.author,
          chapters: [...book.chapters],
          totalChapters: book.totalChapters,
          sameChapter: book.sameChapter,
          isComplete,
        });

        const saved = await getSavedBook(document.id, document.updated_at);
        if (saved) return show(saved, true);

        // The reader has no use for the pictures and the fonts of the book
        const response = await fetch(`${document.file}?content=text`, { signal });
        if (!response.ok) throw new Error(`Could not download the book: ${response.status}`);
        const book = await simpleEpubReader.loadEpub(await response.blob(), (book, isComplete) => {
          show(book, isComplete);
          // With a chapter missing, it's better to try again the next time
          if (isComplete && book.chapters.length === book.totalChapters) saveBook(document.id, document.updated_at, book);
        }, signal);
        show(book, false);
      } catch (error) {
        if (signal.aborted) return;
        console.error('Error loading the book:', error);
        update({ status: error instanceof ApiError && error.status === 404 ? 'not-found' : 'error' });
      }
    };

    load();
    return () => {
      controller.abort();
    };
  }, [documentId]);

  return state;
};
