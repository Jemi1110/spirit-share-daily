import type { SimpleChapter } from '@/services/simpleEpubReader';

/** The EPUB reader names untitled chapters "Chapter 3" */
export const getChapterTitle = ({ title, number }: SimpleChapter) =>
  (/^chapter\s+\d+$/i.test(title) ? `Capítulo ${number}` : title);
