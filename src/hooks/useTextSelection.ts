import { useCallback, useEffect, useState, type RefObject } from 'react';
import { getAbsoluteOffset, getChapterContent, restoreRangeByOffset } from '@/utils/highlightUtils';

export interface BookSelection {
  chapterNumber: number;
  text: string;
  startOffset: number;
  endOffset: number;
  /** Where the selection is in the window */
  rect: DOMRect;
}

const SETTLE_MS = 200;

const readSelection = (book: HTMLElement): BookSelection | null => {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  if (!book.contains(range.startContainer)) return null;

  const start = range.startContainer;
  const chapter = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>('[data-chapter]');
  const chapterNumber = Number(chapter?.dataset.chapter);
  const content = chapterNumber ? getChapterContent(chapterNumber) : null;
  if (!content) return null;

  // A highlight belongs to one chapter: the offsets stop where the chapter ends
  let startOffset = getAbsoluteOffset(content, range.startContainer, range.startOffset);
  let endOffset = getAbsoluteOffset(content, range.endContainer, range.endOffset);
  const selected = restoreRangeByOffset(content, startOffset, endOffset)?.toString() || '';
  const text = selected.trim();
  if (!text) return null;

  startOffset += selected.length - selected.trimStart().length;
  endOffset = startOffset + text.length;
  return { chapterNumber, text, startOffset, endOffset, rect: range.getBoundingClientRect() };
};

/** The text selected in the book, once the reader has finished selecting it */
export const useTextSelection = (bookRef: RefObject<HTMLElement>) => {
  const [selection, setSelection] = useState<BookSelection | null>(null);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    let isMouseDown = false;

    const update = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        if (!isMouseDown) setSelection(bookRef.current && readSelection(bookRef.current));
      }, SETTLE_MS);
    };
    const handleMouseDown = () => {
      isMouseDown = true;
    };
    const handleMouseUp = () => {
      isMouseDown = false;
      update();
    };

    document.addEventListener('selectionchange', update);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    // The menu is placed in the window, so it has to follow the text
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('selectionchange', update);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('scroll', update);
    };
  }, [bookRef]);

  const clearSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  }, []);

  return { selection, clearSelection };
};
