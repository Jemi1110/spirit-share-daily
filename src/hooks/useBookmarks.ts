import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { bookmarkAPI, getToken } from '@/services/api';

interface BookPlace {
  document: string;
  /** Its order in the table of contents */
  chapter_number: number;
  /** Place inside the chapter, from 0 to 1000 */
  position: number;
}

interface BiblePlace {
  bible_id: string;
  chapter_id: string;
}

interface BookmarkText {
  /** The title of the chapter, or "Juan 3" */
  label: string;
  /** The words that were being read. Empty in the Bible */
  text?: string;
}

export type NewBookmark = BookmarkText & (BookPlace | BiblePlace);

export interface Bookmark {
  id: string;
  /** Empty when it's in the Bible */
  document: string | null;
  chapter_number: number;
  position: number;
  bible_id: string;
  chapter_id: string;
  label: string;
  text: string;
  created_at: string;
}

const queryKey = ['bookmarks'];

/** The places the user marked, in their books and the Bible. The newest go first */
export const useBookmarks = () => {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const { data: bookmarks, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => bookmarkAPI.getAll() as Promise<Bookmark[]>,
    enabled: !!getToken(),
  });

  const create = useMutation({
    mutationFn: (bookmark: NewBookmark) => bookmarkAPI.create(bookmark) as Promise<Bookmark>,
    onSuccess: refresh,
    onError: () => toast.error('No se pudo guardar el marcador', { description: 'Inténtalo otra vez en un momento.' }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => bookmarkAPI.delete(id),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo quitar el marcador', { description: 'Inténtalo otra vez en un momento.' }),
  });

  return { bookmarks, isError, refetch, create, remove };
};

/** Opens the reader at the bookmark */
export const getBookmarkPath = ({ document, chapter_number, position }: BookPlace) =>
  `/collaborative-reader/${document}?capitulo=${chapter_number}&posicion=${position}`;
