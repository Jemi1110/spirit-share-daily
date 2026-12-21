import { useEffect, useState } from 'react';
import { ApiError, documentAPI } from '@/services/api';
import { simpleEpubReader, type SimpleChapter, type SimpleEpubBook } from '@/services/simpleEpubReader';

interface Person {
  id: number;
  username: string;
}

export interface BookDocument {
  id: string;
  name: string;
  cover_url: string | null;
  file: string;
  file_type: string;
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
}

const initialState: BookState = { status: 'loading', chapters: [], totalChapters: 0, isComplete: false };

/** Loads a document and reads its EPUB, chapter by chapter */
export const useBook = (documentId: string | undefined): BookState => {
  const [state, setState] = useState<BookState>(initialState);

  useEffect(() => {
    let cancelled = false;
    const update = (changes: Partial<BookState>) => {
      if (!cancelled) setState(current => ({ ...current, ...changes }));
    };

    const load = async () => {
      setState(initialState);
      if (!documentId) return update({ status: 'not-found' });

      try {
        const document = await documentAPI.getById(documentId) as BookDocument;
        if (cancelled) return;
        if (document.file_type !== 'epub') return update({ status: 'unsupported', document });

        const response = await fetch(document.file);
        if (!response.ok) throw new Error(`Could not download the book: ${response.status}`);
        const file = new File([await response.blob()], document.name, { type: 'application/epub+zip' });

        let book: SimpleEpubBook | undefined = undefined;
        book = await simpleEpubReader.loadEpub(file, progress => {
          // The reader keeps adding chapters to the same book object
          if (!book) return;
          update({ chapters: [...book.chapters], isComplete: progress.phase === 'complete' });
        });

        update({
          status: 'ready',
          document,
          author: book.author === 'Unknown Author' ? undefined : book.author,
          chapters: [...book.chapters],
          totalChapters: book.totalChapters,
          isComplete: book.totalChapters === 1,
        });
      } catch (error) {
        console.error('Error loading the book:', error);
        update({ status: error instanceof ApiError && error.status === 404 ? 'not-found' : 'error' });
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  return state;
};
