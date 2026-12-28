import { useCallback, useEffect, useRef, useState } from 'react';
import { readingProgressService } from '@/services/readingProgressService';
import type { SimpleChapter } from '@/services/simpleEpubReader';

const SAVE_INTERVAL_MS = 10_000;

// Measuring the page on every frame of a scroll wears out the battery of a phone
const READ_INTERVAL_MS = 150;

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
  if (elements.length === 0) return null;

  // The last chapter that starts above the reading line, without measuring all of them
  let first = 0;
  let last = elements.length - 1;
  while (first < last) {
    const middle = Math.ceil((first + last) / 2);
    if (elements[middle].getBoundingClientRect().top > READING_LINE) last = middle - 1;
    else first = middle;
  }
  const current = elements[first];

  // The last lines never reach the reading line
  const isAtTheEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (isAtTheEnd) return { chapter: Number(elements[elements.length - 1].dataset.chapter), fraction: 1 };

  const { top, height } = current.getBoundingClientRect();
  return {
    chapter: Number(current.dataset.chapter),
    fraction: Math.min(1, Math.max(0, (READING_LINE - top) / height)),
  };
};

const MAX_TEXT_LENGTH = 200;

/** The words at the reading line, to recognize the place later */
const readText = (chapter: number) => {
  const blocks = getChapterElement(chapter)?.querySelectorAll<HTMLElement>('p, li, blockquote, h1, h2, h3, h4, h5, h6') || [];
  for (const block of blocks) {
    const text = block.textContent?.replace(/\s+/g, ' ').trim();
    if (text && block.getBoundingClientRect().bottom > READING_LINE) return text.slice(0, MAX_TEXT_LENGTH);
  }
  return '';
};

const scrollToPosition = ({ chapter, fraction }: Position) => {
  const element = getChapterElement(chapter);
  if (!element) return;
  // Its real size, not the one estimated for chapters that aren't on the screen
  element.style.contentVisibility = 'visible';
  const { top, height } = element.getBoundingClientRect();
  window.scrollTo({ top: window.scrollY + top + height * fraction - READING_LINE });
};

const getBookPercent = (position: Position, chapters: SimpleChapter[]) => {
  let total = 0;
  let read = 0;
  chapters.forEach(({ order, wordCount }) => {
    total += wordCount;
    if (order < position.chapter) read += wordCount;
    else if (order === position.chapter) read += wordCount * position.fraction;
  });
  return total ? Math.round((read / total) * 100) : 0;
};

interface Options {
  documentId: string | undefined;
  chapters: SimpleChapter[];
  sameChapter: Record<number, number>;
  isComplete: boolean;
  /** Anything that changes the size of the text. The reader stays at the same place. */
  layoutKey: string;
  /** Opened to look at one note: the saved place stays as it was until the reader picks a chapter */
  isVisiting: boolean;
  /** Opened from a bookmark: starts there instead of at the saved place */
  bookmark: { chapter: number; position: number } | null;
}

/** Tracks the place in the book, saves it, and goes back to it the next time */
export const useReadingPosition = ({ documentId, chapters, sameChapter, isComplete, layoutKey, isVisiting, bookmark }: Options) => {
  const positionRef = useRef<Position>({ chapter: 1, fraction: 0 });
  // Only what the page shows: the exact place stays in the ref, so scrolling doesn't draw the reader again
  const [shown, setShown] = useState({ chapter: 1, percent: 0 });
  const [saved, setSaved] = useState<Position | null | undefined>(undefined); // undefined: still loading
  const [isRestored, setIsRestored] = useState(false);
  const [isReading, setIsReading] = useState(!isVisiting);
  const bookRef = useRef({ chapters, isComplete });
  bookRef.current = { chapters, isComplete };

  const setPosition = useCallback((next: Position) => {
    positionRef.current = next;
    const percent = getBookPercent(next, bookRef.current.chapters);
    setShown(current => (
      current.chapter === next.chapter && current.percent === percent ? current : { chapter: next.chapter, percent }
    ));
  }, []);

  // Scroll events wait until the tab is visible. Without noting the place here, a book
  // opened in a background tab would save its first page over the reader's place.
  const moveTo = useCallback((next: Position) => {
    scrollToPosition(next);
    setPosition(next);
  }, [setPosition]);

  // The same place is another percentage of the book when more chapters load
  useEffect(() => setPosition(positionRef.current), [chapters, setPosition]);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const handleScroll = () => {
      timeout ??= setTimeout(() => {
        timeout = undefined;
        const next = readPosition();
        if (next) setPosition(next);
      }, READ_INTERVAL_MS);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [setPosition]);

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    setSaved(undefined);
    setIsRestored(false);
    setPosition({ chapter: 1, fraction: 0 });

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
  }, [documentId, setPosition]);

  // Go back to the saved place as soon as its chapter is on the page
  useEffect(() => {
    if (!isReading || isRestored || saved === undefined || chapters.length === 0) return;
    const start = bookmark ? { chapter: bookmark.chapter, fraction: bookmark.position / POSITION_SCALE } : saved;
    const place = start && { ...start, chapter: sameChapter[start.chapter] ?? start.chapter };
    const isLoaded = place && chapters.some(chapter => chapter.order === place.chapter);
    if (start && !isLoaded && !isComplete) return;

    const hasStartedReading = window.scrollY > READING_LINE;
    if (isLoaded && !hasStartedReading) moveTo(place);
    setIsRestored(true);
  }, [bookmark, chapters, isComplete, isReading, isRestored, moveTo, sameChapter, saved]);

  const lastChapter = chapters[chapters.length - 1]?.order ?? 1;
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
        total_chapters: lastChapter,
        read_percentage,
        reading_time_minutes: readingProgressService.getReadingTime(documentId),
      });
    };

    const interval = setInterval(save, SAVE_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      save();
    };
  }, [documentId, isReading, isRestored, lastChapter]);

  // Changing the font or turning the phone moves the text: stay at the same sentence
  useEffect(() => {
    let { innerWidth } = window;
    const keepPlace = () => {
      if (window.scrollY > READING_LINE) scrollToPosition(positionRef.current);
    };
    // On phones the height changes while scrolling, when the browser hides its address bar. The text doesn't move then.
    const handleResize = () => {
      if (window.innerWidth === innerWidth) return;
      ({ innerWidth } = window);
      keepPlace();
    };
    keepPlace();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [layoutKey]);

  const goToChapter = useCallback((chapter: number) => {
    moveTo({ chapter, fraction: 0 });
    // The reader chose where to be: don't go back to the saved place
    setIsRestored(true);
    setIsReading(true);
  }, [moveTo]);

  /** Where the reader is now, to save a bookmark */
  const getPlace = useCallback(() => {
    const { chapter, fraction } = readPosition() || positionRef.current;
    return { chapter, position: Math.round(fraction * POSITION_SCALE), text: readText(chapter) };
  }, []);

  return {
    getPlace,
    currentChapter: shown.chapter,
    percent: isComplete ? shown.percent : undefined,
    goToChapter,
  };
};
