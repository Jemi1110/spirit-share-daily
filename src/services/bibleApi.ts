// The Bible API (https://scripture.api.bible), through our backend, which keeps its key
import { BASE_URL } from '@/services/api';

const BIBLE_API_BASE_URL = `${BASE_URL}/bible-api`;

interface ApiVersion {
  id: string;
  abbreviation: string;
  abbreviationLocal: string;
  name: string;
  nameLocal: string;
  language: { id: string; name: string; nameLocal: string };
}

/** With who holds its rights */
export interface ApiVersionDetails extends ApiVersion {
  copyright?: string;
  /** HTML, often with the license */
  info?: string;
}

interface ApiBook {
  id: string;
  name: string;
  chapters: { id: string; number: string }[];
}

interface ApiChapter {
  id: string;
  reference: string;
  content: string;
  copyright?: string;
}

interface ApiSearch {
  verses?: { id: string; chapterId: string; reference: string; text: string }[];
  /** When the query is a reference, like "Juan 3:16" */
  passages?: { id: string; chapterIds: string[]; reference: string; content: string }[];
}

const get = async <T>(endpoint: string): Promise<T> => {
  const response = await fetch(`${BIBLE_API_BASE_URL}${endpoint}`);
  if (!response.ok) throw new Error(`Bible API error: ${response.status}`);
  return (await response.json()).data;
};

export const externalBibleAPI = {
  getBibles: () => get<ApiVersion[]>('/bibles'),
  getBiblesDetails: () => get<ApiVersionDetails[]>('/bibles?include-full-details=true'),
  getBooks: (bibleId: string) => get<ApiBook[]>(`/bibles/${bibleId}/books?include-chapters=true`),
  getChapter: (bibleId: string, chapterId: string) => get<ApiChapter>(
    `/bibles/${bibleId}/chapters/${chapterId}?content-type=html&include-notes=false&include-titles=true`
  ),
  /** One verse as plain text. Its id is like "JHN.3.16" */
  getVerse: (bibleId: string, verseId: string) => get<{ reference: string; content: string }>(
    `/bibles/${bibleId}/verses/${verseId}?content-type=text&include-notes=false&include-titles=false&include-verse-numbers=false`
  ),
  search: (bibleId: string, query: string, limit: number) => get<ApiSearch>(
    `/bibles/${bibleId}/search?query=${encodeURIComponent(query)}&limit=${limit}&sort=relevance`
  ),
};
