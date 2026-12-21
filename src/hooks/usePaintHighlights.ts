import { useEffect, type RefObject } from 'react';
import type { Highlight } from '@/hooks/useBookHighlights';
import { findHighlightRange, getChapterContent } from '@/utils/highlightUtils';
import { colorVar } from '@/components/reader/colors';

type PaintedHighlight = Pick<Highlight, 'id' | 'text' | 'color' | 'chapterNumber' | 'startOffset' | 'endOffset'>;

const getTextNodes = (range: Range): Text[] => {
  if (range.commonAncestorContainer instanceof Text) return [range.commonAncestorContainer];
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    if (range.intersectsNode(walker.currentNode)) nodes.push(walker.currentNode as Text);
  }
  return nodes;
};

/** Wraps each piece of text separately, so the book's own tags stay intact */
const paint = (highlight: PaintedHighlight) => {
  const content = getChapterContent(highlight.chapterNumber);
  const range = content && findHighlightRange(content, highlight);
  if (!range) return;

  const { startContainer, startOffset, endContainer, endOffset } = range;
  getTextNodes(range).forEach(node => {
    const piece = document.createRange();
    piece.setStart(node, node === startContainer ? startOffset : 0);
    piece.setEnd(node, node === endContainer ? endOffset : node.length);
    if (piece.collapsed) return;

    const mark = document.createElement('mark');
    mark.className = 'reader-highlight';
    mark.dataset.highlightId = highlight.id;
    piece.surroundContents(mark);
  });
};

const unpaint = (mark: Element) => {
  const parent = mark.parentNode;
  mark.replaceWith(...mark.childNodes);
  parent?.normalize();
};

/** Keeps the highlights painted in the book's text in sync with the list */
export const usePaintHighlights = (
  bookRef: RefObject<HTMLElement>,
  highlights: PaintedHighlight[],
  activeId: string | null,
  /** What the text is made from: when it changes, the marks have to be painted again */
  source: unknown
) => {
  useEffect(() => {
    const book = bookRef.current;
    if (!book) return;

    const marks = new Map<string, HTMLElement[]>();
    const collect = () => {
      marks.clear();
      book.querySelectorAll<HTMLElement>('[data-highlight-id]').forEach(mark => {
        const id = mark.dataset.highlightId!;
        marks.set(id, [...(marks.get(id) || []), mark]);
      });
    };

    collect();
    const wanted = new Set(highlights.map(highlight => highlight.id));
    marks.forEach((elements, id) => {
      if (!wanted.has(id)) elements.forEach(unpaint);
    });
    highlights.forEach(highlight => {
      if (!marks.has(highlight.id)) paint(highlight);
    });

    collect();
    highlights.forEach(highlight => {
      marks.get(highlight.id)?.forEach(mark => {
        mark.style.setProperty('--highlight-color', colorVar(highlight.color));
        mark.toggleAttribute('data-active', highlight.id === activeId);
      });
    });
  }, [bookRef, highlights, activeId, source]);
};
