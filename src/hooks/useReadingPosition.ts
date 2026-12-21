import { useCallback, useEffect, useRef, useState } from 'react';
import { readingProgressService } from '@/services/readingProgressService';
import type { SimpleChapter } from '@/services/simpleEpubReader';

const SAVE_INTERVAL_MS = 10_000;

// Distance from the top of the window to the line considered "being read"
const READING_LINE = 120;

// The backend stores the place inside the chapter as an integer, from 0 to 1000.
// Unlike a number of pixels, it means the same on every screen and font size.
const POSITION_SCALE = 1000;

interface Position {
  chapter: number;
  /** Part of the chapter already read, from 0 to 1 */
  fraction: number;
}

const getChapterElement = (chapter: number) => document.querySelector<HTMLElement>(`[data-chapter="${chapter}"]`);

const readPosition = (): Position | null => {
  const elements = document.querySelectorAll<HTMLElement>('[data-chapter]');
  let current: HTMLElement | undefined;
  for (const element of elements) {
    if (current && element.getBoundingClientRect().top > READING_LINE) break;
    current = element;
  }
  if (!current) return null;

  // The last lines never reach the reading line
  const isAtTheEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (isAtTheEnd) return { chapter: Number(elements[elements.length - 1].dataset.chapter), fraction: 1 };

  const { top, height } = current.getBoundingClientRect();
  return {
    chapter: Number(current.dataset.chapter),
    fraction: Math.min(1, Math.max(0, (READING_LINE - top) / height)),
  };
};

const scrollToPosition = ({ chapter, fraction }: Position) => {
  const element = getChapterElement(chapter);
  if (!element) return;
  const { top, height } = element.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + top + height * fraction - READING_LINE });
};

const getBookPercent = (position: Position, chapters: SimpleChapter[]) => {
  const countWords = (list: SimpleChapter[]) => list.reduce((sum, chapter) => sum + (chapter.wordCount || 0), 0);
  const total = countWords(chapters);
  if (!total) return 0;
  const before = countWords(chapters.filter(chapter => chapter.order < position.chapter));
  const current = chapters.find(chapter => chapter.order === position.chapter)?.wordCount || 0;
  return Math.round(((before + current * position.fraction) / total) * 100);
};

interface Options {
  documentId: string | undefined;
  chapters: SimpleChapter[];
  totalChapters: number;
  isComplete: boolean;
  /** Anything that changes the size of the text. The reader stays at the same place. */
  layoutKey: string;
  /** Opened to look at one note: the saved place stays as it was until the reader picks a chapter */
  isVisiting: boolean;
}

/** Tracks the place in the book, saves it, and goes back to it the next time */
export const useReadingPosition = ({ documentId, chapters, totalChapters, isComplete, layoutKey, isVisiting }: Options) => {
  const positionRef = useRef<Position>({ chapter: 1, fraction: 0 });
  const [position, setPosition] = useState(positionRef.current);
  const [saved, setSaved] = useState<Position | null | undefined>(undefined); // undefined: still loading
  const [isRestored, setIsRestored] = useState(false);
  const [isReading, setIsReading] = useState(!isVisiting);
  const bookRef = useRef({ chapters, isComplete });
  bookRef.current = { chapters, isComplete };

  // Scroll events wait until the tab is visible. Without noting the place here, a book
  // opened in a background tab would save its first page over the reader's place.
  const moveTo = useCallback((next: Position) => {
    scrollToPosition(next);
    positionRef.current = next;
    setPosition(next);
  }, []);

  useEffect(() => {
    let frame = 0;
    const handleScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = readPosition();
        if (!next) return;
        positionRef.current = next;
        setPosition(next);
      });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    setSaved(undefined);
    setIsRestored(false);
    positionRef.current = { chapter: 1, fraction: 0 };
    setPosition(positionRef.current);

    readingProgressService.loadProgress(documentId, '').then(progress => {
      if (cancelled) return;
      setSaved(progress && {
        chapter: progress.current_chapter,
        fraction: Math.min(1, progress.scroll_position / POSITION_SCALE),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  // Go back to the saved place as soon as its chapter is on the page
  useEffect(() => {
    if (!isReading || isRestored || saved === undefined || chapters.length === 0) return;
    const isLoaded = saved && chapters.some(chapter => chapter.order === saved.chapter);
    if (saved && !isLoaded && !isComplete) return;

    const hasStartedReading = window.scrollY > READING_LINE;
    if (isLoaded && !hasStartedReading) moveTo(saved);
    setIsRestored(true);
  }, [chapters, isComplete, isReading, isRestored, moveTo, saved]);

  useEffect(() => {
    if (!documentId || !isReading || !isRestored) return;
    let lastSaved = '';

    const save = () => {
      const { chapter, fraction } = positionRef.current;
      const scroll_position = Math.round(fraction * POSITION_SCALE);
      const { chapters, isComplete } = bookRef.current;
      const read_percentage = isComplete ? getBookPercent(positionRef.current, chapters) : undefined;
      const key = `${chapter}:${scroll_position}:${read_percentage}`;
      if (key === lastSaved) return;
      lastSaved = key;
      readingProgressService.saveProgress({
        document_id: documentId,
        current_chapter: chapter,
        scroll_position,
        total_chapters: totalChapters,
        read_percentage,
        reading_time_minutes: readingProgressService.getReadingTime(documentId),
      });
    };

    const interval = setInterval(save, SAVE_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      save();
    };
  }, [documentId, isReading, isRestored, totalChapters]);

  // Changing the font or turning the phone moves the text: stay at the same sentence
  useEffect(() => {
    const keepPlace = () => {
      if (window.scrollY > READING_LINE) scrollToPosition(positionRef.current);
    };
    keepPlace();
    window.addEventListener('resize', keepPlace);
    return () => window.removeEventListener('resize', keepPlace);
  }, [layoutKey]);

  const goToChapter = useCallback((chapter: number) => {
    moveTo({ chapter, fraction: 0 });
    // The reader chose where to be: don't go back to the saved place
    setIsRestored(true);
    setIsReading(true);
  }, [moveTo]);

  return {
    currentChapter: position.chapter,
    percent: isComplete ? getBookPercent(position, chapters) : undefined,
    goToChapter,
  };
};
