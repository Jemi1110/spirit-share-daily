import { useEffect, useState, type RefObject } from 'react';
import type { Highlight } from '@/hooks/useBookHighlights';

/** Distance from the top of the book to each painted highlight. Call it after usePaintHighlights. */
export const useHighlightPositions = (
  bookRef: RefObject<HTMLElement>,
  highlights: Highlight[],
  chapterCount: number
) => {
  const [positions, setPositions] = useState<Record<string, number>>({});

  useEffect(() => {
    const book = bookRef.current;
    if (!book) return;

    const measure = () => {
      const bookTop = book.getBoundingClientRect().top;
      const next: Record<string, number> = {};
      book.querySelectorAll<HTMLElement>('[data-highlight-id]').forEach(mark => {
        const id = mark.dataset.highlightId!;
        if (!(id in next)) next[id] = mark.getBoundingClientRect().top - bookTop;
      });
      setPositions(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(book);
    return () => observer.disconnect();
  }, [bookRef, highlights, chapterCount]);

  return positions;
};
