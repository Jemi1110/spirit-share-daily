import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Audience } from '@/hooks/useAudience';
import { parseCommentText, type Comment, type Highlight } from '@/hooks/useBookHighlights';
import { bibleHighlightAPI, getToken } from '@/services/api';

export interface BibleNote {
  id: string;
  user: number;
  user_name: string;
  text: string;
  /** A voice note */
  audio_url: string | null;
  created_at: string;
}

export interface BibleHighlight {
  id: string;
  user: number;
  user_name: string;
  /** The Bible version: an id of the Bible API, or `user-` and the id of an uploaded one */
  bible_id: string;
  chapter_id: string;
  reference: string;
  text: string;
  color: string;
  category: string;
  /** Character offsets inside the chapter */
  start_offset: number;
  end_offset: number;
  visibility: 'private' | 'group' | 'everyone';
  group: string | null;
  group_name: string | null;
  comments: BibleNote[];
  created_at: string;
}

export type NewBibleHighlight = Pick<
  BibleHighlight,
  'bible_id' | 'chapter_id' | 'reference' | 'text' | 'color' | 'category' | 'start_offset' | 'end_offset' | 'visibility' | 'group'
>;

export const HIGHLIGHT_CATEGORIES = [
  { id: 'promise', name: 'Promesas', color: 'yellow' },
  { id: 'prayer', name: 'Oración', color: 'blue' },
  { id: 'wisdom', name: 'Sabiduría', color: 'green' },
  { id: 'comfort', name: 'Consuelo', color: 'pink' },
  { id: 'guidance', name: 'Guía', color: 'purple' },
  { id: 'praise', name: 'Alabanza', color: 'orange' },
];

const queryKey = ['bible-highlights'];
const chapterKey = ['bible-chapter-highlights'];

export const toVisibility = (audience: Audience): Pick<BibleHighlight, 'visibility' | 'group'> => (
  audience === 'everyone' || audience === 'private'
    ? { visibility: audience, group: null }
    : { visibility: 'group', group: audience }
);

/** In the shape the notes panel of the books uses */
export const toThreadHighlight = (highlight: BibleHighlight): Highlight => ({
  id: highlight.id,
  userId: String(highlight.user),
  userName: highlight.user_name,
  text: highlight.text,
  color: highlight.color,
  chapterNumber: 1,
  startOffset: highlight.start_offset,
  endOffset: highlight.end_offset,
  audience: highlight.visibility === 'group' ? highlight.group || 'private' : highlight.visibility,
  groupName: highlight.group_name || undefined,
  createdAt: highlight.created_at,
  comments: highlight.comments.map((note): Comment => ({
    id: note.id,
    highlightId: highlight.id,
    userId: String(note.user),
    userName: note.user_name,
    chapterNumber: 1,
    timestamp: note.created_at,
    reactions: [],
    ...(note.audio_url
      ? { type: 'audio', audioUrl: note.audio_url, content: note.text || undefined }
      : parseCommentText(note.text)),
  })),
});

/** The user's own highlights in the Bible */
export const useBibleHighlights = () => {
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([queryKey, chapterKey].map(key => queryClient.invalidateQueries({ queryKey: key })));

  const { data: highlights, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => bibleHighlightAPI.getAll() as Promise<BibleHighlight[]>,
    enabled: !!getToken(),
  });

  const create = useMutation({
    mutationFn: (highlight: NewBibleHighlight) => bibleHighlightAPI.create(highlight) as Promise<BibleHighlight>,
    onSuccess: created => {
      queryClient.setQueryData<BibleHighlight[]>(queryKey, (current = []) => [created, ...current]);
      return refresh();
    },
    onError: () => toast.error('No se pudo guardar el subrayado. Inténtalo otra vez.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => bibleHighlightAPI.delete(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<BibleHighlight[]>(queryKey, (current = []) => current.filter(item => item.id !== id));
      return refresh();
    },
    onError: () => toast.error('No se pudo quitar el subrayado'),
  });

  return { highlights, isError, refetch, create, remove };
};

// How often we look for what others highlighted and wrote
const REFRESH_INTERVAL_MS = 15_000;

/** The highlights of a chapter the user can see, theirs and their group's, and what to do with their notes */
export const useBibleChapterHighlights = (bibleId: string, chapterId: string) => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...chapterKey, bibleId, chapterId],
    queryFn: () => bibleHighlightAPI.getChapter(bibleId, chapterId) as Promise<BibleHighlight[]>,
    enabled: !!getToken() && !!chapterId,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const options = (errorMessage: string) => ({
    onSuccess: () => Promise.all([queryKey, chapterKey].map(key => queryClient.invalidateQueries({ queryKey: key }))),
    onError: () => toast.error(errorMessage, { description: 'Revisa tu conexión e inténtalo otra vez.' }),
  });

  const update = useMutation({
    mutationFn: ({ id, ...data }: { id: string; color?: string; visibility?: string; group?: string | null }) =>
      bibleHighlightAPI.update(id, data),
    ...options('No se pudo cambiar el subrayado'),
  });
  const addNote = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => bibleHighlightAPI.addComment(id, text),
    ...options('No se pudo guardar la nota'),
  });
  const addVoiceNote = useMutation({
    mutationFn: ({ id, audio }: { id: string; audio: Blob }) => bibleHighlightAPI.addVoiceNote(id, audio),
    ...options('No se pudo guardar la nota de voz'),
  });
  const editNote = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => bibleHighlightAPI.updateComment(id, text),
    ...options('No se pudo editar la nota'),
  });
  const deleteNote = useMutation({
    mutationFn: (id: string) => bibleHighlightAPI.deleteComment(id),
    ...options('No se pudo borrar la nota'),
  });

  return { highlights: query.data || [], update, addNote, addVoiceNote, editNote, deleteNote };
};
