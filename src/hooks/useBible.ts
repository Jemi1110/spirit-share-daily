import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { bibleChapterAPI, documentAPI, getToken } from '@/services/api';
import { externalBibleAPI } from '@/services/bibleApi';
import { loadUploadedBible } from '@/services/uploadedBible';
import type { BookDocument } from '@/hooks/useBook';
import { getApiChapterHtml, getVersesHtml } from '@/utils/bibleHtml';
import { BIBLE_PLANS_KEY, type BiblePlan } from '@/utils/biblePlan';

// A Bible doesn't change: once loaded, it's kept until the page is closed
const FOREVER = { staleTime: Infinity, gcTime: Infinity };
const UPLOADED_PREFIX = 'user-';
const MAX_RESULTS = 30;

// Reina-Valera 1909: public domain, so every API.Bible key can read it
export const DEFAULT_PASSAGE = { bibleId: '592420522e16049f-01', chapterId: 'GEN.1' };

export interface BibleVersion {
  id: string;
  name: string;
  abbreviation: string;
  language: string;
}

export interface BibleBook {
  id: string;
  name: string;
  chapters: { id: string; number: string }[];
}

export interface BibleResult {
  id: string;
  chapterId: string;
  verse: string;
  reference: string;
  text: string;
}

export const getUploadedBibleId = (documentId: string) => `${UPLOADED_PREFIX}${documentId}`;
export const isUploadedBible = (bibleId: string) => bibleId.startsWith(UPLOADED_PREFIX);
const getDocumentId = (bibleId: string) => bibleId.startsWith(UPLOADED_PREFIX) ? bibleId.slice(UPLOADED_PREFIX.length) : null;

const fetchUploaded = (queryClient: QueryClient, documentId: string) => queryClient.fetchQuery({
  queryKey: ['uploaded-bible', documentId],
  queryFn: () => loadUploadedBible(documentId),
  ...FOREVER,
});

/** "Español" for the ones the app knows, or as the language calls itself */
export const getLanguageName = (language: { name: string; nameLocal: string }) => LANGUAGE_NAMES[language.name] || language.nameLocal || language.name;

const LANGUAGE_NAMES: Record<string, string> = { Spanish: 'Español', English: 'Inglés' };
export const UPLOADED_LANGUAGE = 'Tus Biblias';
const FIRST_LANGUAGES = [UPLOADED_LANGUAGE, ...Object.values(LANGUAGE_NAMES)];

/** The user's own Bibles first, then the ones in Spanish and English */
export const useBibleVersions = () => {
  const external = useQuery({
    queryKey: ['bible-versions'],
    queryFn: async () => (await externalBibleAPI.getBibles()).map((version): BibleVersion => ({
      id: version.id,
      name: version.nameLocal || version.name,
      abbreviation: version.abbreviationLocal || version.abbreviation,
      language: getLanguageName(version.language),
    })),
    ...FOREVER,
  });
  const { data: documents } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documentAPI.getAll() as Promise<(BookDocument & { is_bible: boolean })[]>,
  });

  const uploaded = (documents || []).filter(document => document.is_bible).map((document): BibleVersion => ({
    id: getUploadedBibleId(document.id),
    name: document.name.replace(/\.(json|xml|txt)$/i, ''),
    abbreviation: '',
    language: UPLOADED_LANGUAGE,
  }));
  const rank = ({ language }: BibleVersion) => (FIRST_LANGUAGES.indexOf(language) + 1) || Infinity;
  const versions = [...uploaded, ...(external.data || [])]
    .sort((a, b) => (rank(a) === rank(b) ? a.language.localeCompare(b.language) : rank(a) - rank(b)));
  return { versions, isLoading: external.isLoading, isError: external.isError };
};

export const useBibleBooks = (bibleId: string) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['bible-books', bibleId],
    queryFn: async (): Promise<BibleBook[]> => {
      const documentId = getDocumentId(bibleId);
      if (documentId) return (await fetchUploaded(queryClient, documentId)).books;
      const books = await externalBibleAPI.getBooks(bibleId);
      return books
        .map(({ id, name, chapters }) => ({ id, name, chapters: chapters.filter(({ number }) => /^\d/.test(number)) }))
        .filter(book => book.chapters.length > 0);
    },
    ...FOREVER,
  });
};

const getChapterQuery = (queryClient: QueryClient, bibleId: string, chapterId: string) => ({
  queryKey: ['bible-chapter', bibleId, chapterId],
  queryFn: async (): Promise<{ html: string; copyright?: string }> => {
    const documentId = getDocumentId(bibleId);
    if (documentId) {
      const { books } = await fetchUploaded(queryClient, documentId);
      const chapter = books.flatMap(book => book.chapters).find(({ id }) => id === chapterId);
      if (!chapter) throw new Error(`No chapter ${chapterId}`);
      return { html: getVersesHtml(chapter.verses) };
    }
    const chapter = await externalBibleAPI.getChapter(bibleId, chapterId);
    return { html: getApiChapterHtml(chapter.content, chapter.reference), copyright: chapter.copyright };
  },
  ...FOREVER,
});

export const useBibleChapter = (bibleId: string, chapterId: string | undefined) =>
  useQuery({ ...getChapterQuery(useQueryClient(), bibleId, chapterId || ''), enabled: !!chapterId });

/** So the next chapter opens at once */
export const usePrefetchChapter = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (bibleId: string, chapterId: string) => queryClient.prefetchQuery(getChapterQuery(queryClient, bibleId, chapterId)),
    [queryClient]
  );
};

export const useBibleSearch = (bibleId: string, query: string) => {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['bible-search', bibleId, query],
    queryFn: async (): Promise<BibleResult[]> => {
      const documentId = getDocumentId(bibleId);
      if (documentId) {
        const words = query.toLowerCase();
        const { books } = await fetchUploaded(queryClient, documentId);
        const results: BibleResult[] = [];
        for (const book of books) {
          for (const chapter of book.chapters) {
            for (const [verse, text] of Object.entries(chapter.verses)) {
              const reference = `${book.name} ${chapter.number}:${verse}`;
              if (!text.toLowerCase().includes(words) && reference.toLowerCase() !== words) continue;
              results.push({ id: `${chapter.id}.${verse}`, chapterId: chapter.id, verse, reference, text });
              if (results.length === MAX_RESULTS) return results;
            }
          }
        }
        return results;
      }

      const { verses = [], passages = [] } = await externalBibleAPI.search(bibleId, query, MAX_RESULTS);
      const getText = (html: string) => {
        const { body } = new DOMParser().parseFromString(html, 'text/html');
        body.querySelectorAll('[data-number], .s, .s1, .s2').forEach(element => element.remove());
        return body.textContent || '';
      };
      return [
        ...passages.map(({ id, chapterIds, reference, content }) => ({
          id, chapterId: chapterIds[0], verse: id.split('-')[0].split('.')[2] || '1', reference, text: getText(content),
        })),
        ...verses.map(({ id, chapterId, reference, text }) => ({
          id, chapterId, verse: id.split('.')[2], reference, text: getText(text),
        })),
      ];
    },
    enabled: !!query,
    ...FOREVER,
  });
};

const readKey = ['bible-chapters-read'];

/** The chapters the user has read, in any version */
export const useChaptersRead = () => {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: readKey,
    queryFn: () => bibleChapterAPI.getAll() as Promise<string[]>,
    enabled: !!getToken(),
  });
  const setRead = useMutation({
    mutationFn: ({ chapterId, isRead }: { chapterId: string; isRead: boolean }) =>
      (isRead ? bibleChapterAPI.markRead(chapterId) : bibleChapterAPI.unmarkRead(chapterId)),
    onMutate: ({ chapterId, isRead }) => {
      const change = (current: string[] = []) => {
        const others = current.filter(id => id !== chapterId);
        return isRead ? [...others, chapterId] : others;
      };
      queryClient.setQueryData<string[]>(readKey, change);
      queryClient.setQueryData<BiblePlan[]>(BIBLE_PLANS_KEY, plans => plans?.map(plan => (
        plan.books.includes(chapterId.split('.')[0]) ? { ...plan, read: change(plan.read) } : plan
      )));
    },
    onError: () => toast.error('No se pudo guardar tu avance'),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: readKey });
      queryClient.invalidateQueries({ queryKey: BIBLE_PLANS_KEY });
    },
  });
  return { chaptersRead: data || [], setRead };
};

/**
 * The Bible to read: the one asked for, unless the server's key has no access to it
 * (each API.Bible key reads only some versions). Then the default one. Null while that isn't known
 */
export const useAvailableBibleId = (bibleId: string) => {
  const { versions, isLoading, isError } = useBibleVersions();
  if (isUploadedBible(bibleId) || isError) return bibleId;
  if (isLoading) return null;
  return versions.some(version => version.id === bibleId) ? bibleId : DEFAULT_PASSAGE.bibleId;
};

const POSITION_KEY = 'bible-position';

/** Where the Bible was left open, on this device */
export const getBiblePosition = (): typeof DEFAULT_PASSAGE & { reference?: string } => {
  try {
    return { ...DEFAULT_PASSAGE, ...JSON.parse(localStorage.getItem(POSITION_KEY) || '{}') };
  } catch {
    return DEFAULT_PASSAGE;
  }
};
export const saveBiblePosition = (position: { bibleId: string; chapterId: string; reference: string }) =>
  localStorage.setItem(POSITION_KEY, JSON.stringify(position));

export const getPassagePath = (bibleId: string, chapterId: string, verse?: string) =>
  `/bible/read/${encodeURIComponent(bibleId)}/${encodeURIComponent(chapterId)}${verse ? `?v=${encodeURIComponent(verse)}` : ''}`;
