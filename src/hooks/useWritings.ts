import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Partner } from '@/hooks/useSeries';
import { blogAPI, commentAPI, devotionalAPI } from '@/services/api';

export interface Writing {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  user: { id: number; username: string; avatar?: string | null };
  amen_count: number;
  /** Whether the current user said amen */
  has_amen: boolean;
  comment_count: number;
  /** In whose name it's published, when it isn't the person's own */
  partner: Partner | null;
}

export type WritingForm = Pick<Writing, 'title' | 'content'> & { partner_id?: string };

/** Devotionals and blog articles are the same thing with different names */
export const WRITING_KINDS = {
  devotionals: {
    api: devotionalAPI,
    newTitle: 'Nuevo devocional',
    confirmDelete: '¿Eliminar este devocional? No se puede deshacer.',
  },
  blog: {
    api: blogAPI,
    newTitle: 'Nuevo artículo',
    confirmDelete: '¿Eliminar este artículo? No se puede deshacer.',
  },
} as const;

export type WritingKind = keyof typeof WRITING_KINDS;

export const useWritings = (kind: WritingKind) => useQuery({
  queryKey: [kind],
  queryFn: () => WRITING_KINDS[kind].api.getAll() as Promise<Writing[]>,
});

export const useWriting = (kind: WritingKind, id: string) => useQuery({
  queryKey: [kind, id],
  queryFn: () => WRITING_KINDS[kind].api.getById(id) as Promise<Writing>,
});

export interface WritingComment {
  id: string;
  content: string;
  created_at: string;
  user: { id: number; username: string; avatar?: string | null };
}

export const useWritingComments = (kind: WritingKind, id: string) => {
  const queryClient = useQueryClient();
  const { api } = WRITING_KINDS[kind];
  // Under the same key as the text, so the count is refreshed too
  const queryKey = [kind, id, 'comments'];
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: [kind] }),
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  ]);

  const query = useQuery({
    queryKey,
    queryFn: () => api.getComments(id) as Promise<WritingComment[]>,
    refetchInterval: 30_000,
  });
  const add = useMutation({
    mutationFn: (content: string) => api.addComment(id, content),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo publicar. Tu comentario sigue aquí, inténtalo otra vez.'),
  });
  const remove = useMutation({
    mutationFn: (commentId: string) => commentAPI.delete(commentId),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo eliminar el comentario'),
  });
  return { ...query, add, remove };
};

export const useWritingMutations = (kind: WritingKind) => {
  const queryClient = useQueryClient();
  const { api } = WRITING_KINDS[kind];
  const refresh = () => queryClient.invalidateQueries({ queryKey: [kind] });

  const save = useMutation({
    mutationFn: ({ id, ...form }: WritingForm & { id?: string }) => (id ? api.update(id, form) : api.create(form)),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo guardar. Tu texto sigue aquí, inténtalo otra vez.'),
  });
  const amen = useMutation({
    mutationFn: ({ id, isOn }: { id: string; isOn: boolean }) => api.setAmen(id, isOn),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo guardar tu amén'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: [kind, id] });
      return refresh();
    },
    onError: () => toast.error('No se pudo eliminar'),
  });
  return { save, amen, remove };
};
