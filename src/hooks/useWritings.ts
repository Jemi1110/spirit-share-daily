import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { blogAPI, devotionalAPI } from '@/services/api';

export interface Writing {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  user: { id: number; username: string };
}

export type WritingForm = Pick<Writing, 'title' | 'content'>;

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

export const useWritingMutations = (kind: WritingKind) => {
  const queryClient = useQueryClient();
  const { api } = WRITING_KINDS[kind];
  const refresh = () => queryClient.invalidateQueries({ queryKey: [kind] });

  const save = useMutation({
    mutationFn: ({ id, ...form }: WritingForm & { id?: string }) => (id ? api.update(id, form) : api.create(form)),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo guardar. Tu texto sigue aquí, inténtalo otra vez.'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: [kind, id] });
      return refresh();
    },
    onError: () => toast.error('No se pudo eliminar'),
  });
  return { save, remove };
};
