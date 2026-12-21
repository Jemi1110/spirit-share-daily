import { memo, useMemo } from 'react';
import type { SimpleChapter } from '@/services/simpleEpubReader';
import { sanitizeBookHtml } from '@/utils/sanitizeBookHtml';
import { getChapterTitle } from './chapterTitle';

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

// Most books already print the title at the start of the chapter
const startsWithTitle = (html: string, title: string) => {
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent || '';
  return normalize(text.slice(0, 400)).includes(normalize(title));
};

/** Memoized: highlights are painted inside this HTML, so React must not write it again */
export const BookChapter = memo(({ chapter }: { chapter: SimpleChapter }) => {
  const html = useMemo(() => sanitizeBookHtml(chapter.content), [chapter.content]);
  const showTitle = useMemo(() => !startsWithTitle(html, chapter.title), [html, chapter.title]);
  const content = useMemo(() => ({ __html: html }), [html]);

  return (
    <section data-chapter={chapter.order} className="border-t border-border py-14 first:border-t-0 first:pt-0">
      {showTitle && <h2 className="!mt-0">{getChapterTitle(chapter)}</h2>}
      <div data-chapter-content dangerouslySetInnerHTML={content} />
    </section>
  );
});
BookChapter.displayName = 'BookChapter';
