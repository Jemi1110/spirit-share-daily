import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Audience } from '@/hooks/useAudience';
import { ApiError, bookHighlightAPI, getToken } from '@/services/api';

export interface Comment {
  id: string;
  highlightId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  content?: string;
  audioUrl?: string;
  type: 'text' | 'audio' | 'emoji';
  emoji?: string;
  chapterNumber: number;
  timestamp: string;
  reactions: { userName: string; emoji: string }[];
  /** Not saved yet */
  isPending?: boolean;
}

export interface Highlight {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  color: string;
  chapterNumber: number;
  /** Character offsets inside the chapter content */
  startOffset: number;
  endOffset: number;
  /** Who can see it: 'everyone', 'private' or the id of a group */
  audience: Audience;
  groupName?: string;
  comments: Comment[];
  createdAt: string;
}

interface ApiComment {
  id: string;
  user: number;
  user_name: string;
  text: string;
  /** A voice note */
  audio_url: string | null;
  created_at: string;
}

interface ApiHighlight {
  id: string;
  user: number;
  user_name: string;
  chapter_number: number;
  highlighted_text: string;
  color: string;
  start_offset: number;
  end_offset: number;
  visibility: 'everyone' | 'group' | 'private';
  group: string | null;
  group_name: string | null;
  created_at: string;
  comments: ApiComment[];
}

// Always the same list, so nothing is drawn again while there are none
const noHighlights: Highlight[] = [];

// How often we check for notes written by other readers
const REFRESH_INTERVAL_MS = 30_000;

// Emoji reactions are stored as comments whose text is a single emoji
const SINGLE_EMOJI = /^\p{Extended_Pictographic}\uFE0F?$/u;

export const parseCommentText = (text: string): Pick<Comment, 'type' | 'content' | 'emoji'> => (
  SINGLE_EMOJI.test(text) ? { type: 'emoji', emoji: text } : { type: 'text', content: text }
);

const toComment = (comment: ApiComment, highlight: ApiHighlight): Comment => ({
  id: comment.id,
  highlightId: highlight.id,
  userId: String(comment.user),
  userName: comment.user_name,
  chapterNumber: highlight.chapter_number,
  timestamp: comment.created_at,
  reactions: [],
  ...(comment.audio_url
    ? { type: 'audio', audioUrl: comment.audio_url, content: comment.text || undefined }
    : parseCommentText(comment.text)),
});

const toHighlight = (highlight: ApiHighlight): Highlight => ({
  id: highlight.id,
  userId: String(highlight.user),
  userName: highlight.user_name,
  text: highlight.highlighted_text,
  color: highlight.color,
  chapterNumber: highlight.chapter_number,
  startOffset: highlight.start_offset,
  endOffset: highlight.end_offset,
  // A deleted group leaves its notes visible only to their author
  audience: highlight.visibility === 'group' ? highlight.group || 'private' : highlight.visibility,
  groupName: highlight.group_name || undefined,
  comments: highlight.comments.map(comment => toComment(comment, highlight)),
  createdAt: highlight.created_at,
});

const toVisibility = (audience: Audience) => (
  audience === 'everyone' || audience === 'private'
    ? { visibility: audience, group: null }
    : { visibility: 'group', group: audience }
);

const showSaveError = (error: Error, message: string) => {
  let description = 'Revisa tu conexión e inténtalo otra vez.';
  if (error instanceof ApiError) {
    description = error.status === 401
      ? 'Inicia sesión de nuevo e inténtalo otra vez.'
      : 'Puede que algo haya cambiado. Recarga la página e inténtalo otra vez.';
  }
  toast.error(message, { description });
};

/**
 * Highlights and comments of a document, stored in the backend.
 * Changes show up immediately and are undone, with a notice, if they can't be saved.
 */
export const useBookHighlights = (documentId: string | undefined, documentTitle: string | undefined) => {
  const queryClient = useQueryClient();

  const { data: highlights = noHighlights } = useQuery({
    queryKey: ['reader-highlights', documentId],
    queryFn: async () => (await bookHighlightAPI.getByDocument(documentId!) as ApiHighlight[]).map(toHighlight),
    enabled: !!documentId,
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  const useSave = <T,>(
    save: (variables: T) => Promise<unknown>,
    applyLocally: (highlights: Highlight[], variables: T) => Highlight[],
    errorMessage: string
  ) => {
    const queryKey = ['reader-highlights', documentId];
    return useMutation({
      mutationKey: queryKey,
      // One at a time, so a comment never reaches the server before its highlight
      scope: { id: `reader-highlights-${documentId}` },
      mutationFn: save,
      onMutate: async (variables: T) => {
        await queryClient.cancelQueries({ queryKey });
        const previous = queryClient.getQueryData<Highlight[]>(queryKey);
        queryClient.setQueryData<Highlight[]>(queryKey, (current = []) => applyLocally(current, variables));
        return { previous };
      },
      onError: (error: Error, _variables, context) => {
        queryClient.setQueryData(queryKey, context?.previous);
        showSaveError(error, errorMessage);
      },
      onSettled: () => {
        // Wait for the last pending change, or the refresh would hide the others
        if (queryClient.isMutating({ mutationKey: queryKey }) === 1) {
          return queryClient.invalidateQueries({ queryKey });
        }
      },
    }).mutate;
  };

  const create = useSave<Highlight>(
    highlight => bookHighlightAPI.create({
      id: highlight.id,
      document_id: documentId,
      document_title: documentTitle || 'Libro',
      chapter_number: highlight.chapterNumber,
      highlighted_text: highlight.text,
      color: highlight.color,
      start_offset: highlight.startOffset,
      end_offset: highlight.endOffset,
      ...toVisibility(highlight.audience),
    }),
    (current, highlight) => [...current, highlight],
    'No se pudo guardar el subrayado'
  );

  const changeColor = useSave<{ highlightId: string; color: string }>(
    ({ highlightId, color }) => bookHighlightAPI.update(highlightId, { color }),
    (current, { highlightId, color }) => current.map(h => (h.id === highlightId ? { ...h, color } : h)),
    'No se pudo cambiar el color'
  );

  const changeAudience = useSave<{ highlightId: string; audience: Audience }>(
    ({ highlightId, audience }) => bookHighlightAPI.update(highlightId, toVisibility(audience)),
    (current, { highlightId, audience }) => current.map(h => (h.id === highlightId ? { ...h, audience } : h)),
    'No se pudo cambiar quién lo ve'
  );

  const remove = useSave<string>(
    highlightId => bookHighlightAPI.delete(highlightId),
    (current, highlightId) => current.filter(h => h.id !== highlightId),
    'No se pudo eliminar el subrayado'
  );

  const addComment = useSave<Comment>(
    comment => bookHighlightAPI.addComment(comment.highlightId, { text: comment.content || comment.emoji || '' }),
    (current, comment) => current.map(h => (
      h.id === comment.highlightId ? { ...h, comments: [...h.comments, comment] } : h
    )),
    'No se pudo guardar el comentario'
  );

  const addVoiceNote = useSave<Comment & { audio: Blob }>(
    ({ highlightId, audio }) => bookHighlightAPI.addVoiceNote(highlightId, audio),
    (current, { audio: _audio, ...comment }) => current.map(h => (
      h.id === comment.highlightId ? { ...h, comments: [...h.comments, comment] } : h
    )),
    'No se pudo guardar la nota de voz'
  );

  const editComment = useSave<{ commentId: string; content: string }>(
    ({ commentId, content }) => bookHighlightAPI.updateComment(commentId, { text: content }),
    (current, { commentId, content }) => current.map(h => ({
      ...h,
      comments: h.comments.map(c => (c.id === commentId ? { ...c, content } : c)),
    })),
    'No se pudo editar el comentario'
  );

  const deleteComment = useSave<string>(
    commentId => bookHighlightAPI.deleteComment(commentId),
    (current, commentId) => current.map(h => ({ ...h, comments: h.comments.filter(c => c.id !== commentId) })),
    'No se pudo eliminar el comentario'
  );

  /** Writing needs an account. Returns false, with a notice, when nobody is logged in. */
  const checkLogin = useCallback(() => {
    if (getToken()) return true;
    toast.error('Inicia sesión para subrayar y comentar');
    return false;
  }, []);

  return { highlights, create, changeColor, changeAudience, remove, addComment, addVoiceNote, editComment, deleteComment, checkLogin };
};
