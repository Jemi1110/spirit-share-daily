import { documentAPI } from '@/services/api';
import { XMLBibleParser } from '@/services/xmlBibleParser';
import { findCanonBook } from '@/utils/bibleCanon';
import { getSpanishBookName } from './bibleBookNames';

interface UploadedBook {
  id: string;
  name: string;
  chapters: { id: string; number: string; verses: Record<string, string> }[];
}

interface UploadedDocument {
  name: string;
  file: string | null;
  parsed_content: { books?: unknown; raw_xml?: string } | null;
}

/** What an uploaded file may have in a book or a chapter */
interface RawItem {
  id?: string | number;
  number?: string | number;
  name?: string;
  chapters?: unknown;
  verses?: Record<string, string>;
}

/** A book can come in a list, or in an object where the key is its id. The same for its chapters */
const toEntries = (value: unknown): [string, RawItem][] => (Array.isArray(value)
  ? (value as RawItem[]).map(item => [String(item.id ?? item.number ?? item.name), item])
  : Object.entries((value || {}) as Record<string, RawItem>));

/** Uses the same ids as the other versions, so going from one to another keeps the passage */
const normalizeBooks = (books: unknown): UploadedBook[] => toEntries(books)
  .map(([key, book]) => {
    const originalName = book.name || key;
    const canon = findCanonBook(originalName) || findCanonBook(getSpanishBookName(originalName));
    const id = canon?.id || key;
    return {
      id,
      name: canon?.name || originalName,
      chapters: toEntries(book.chapters).map(([chapterKey, chapter]) => {
        const number = String(chapter.number || chapterKey);
        return { id: `${id}.${number}`, number, verses: chapter.verses || (chapter as Record<string, string>) };
      }),
    };
  })
  .filter(book => book.chapters.length > 0);

const parseText = (text: string) => {
  if (!text.trim().startsWith('<')) {
    const data = JSON.parse(text);
    return data.books || data.Bible;
  }
  const result = new XMLBibleParser().parseXMLBible(text);
  if (!result.success) throw new Error(result.error);
  return result.data!.books;
};

export const loadUploadedBible = async (documentId: string) => {
  const document = await documentAPI.getById(documentId) as UploadedDocument;
  const parsed = document.parsed_content;
  let books = normalizeBooks(parsed?.books);
  if (books.length === 0) {
    let text = parsed?.raw_xml;
    if (!text && document.file) text = await (await fetch(document.file)).text();
    books = normalizeBooks(text && parseText(text));
  }
  if (books.length === 0) throw new Error('The uploaded Bible has no books');
  return { name: document.name.replace(/\.(json|xml|txt)$/i, ''), books };
};
