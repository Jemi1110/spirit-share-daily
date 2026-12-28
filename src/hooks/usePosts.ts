import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Audience } from '@/utils/audience';
import { postAPI } from '@/services/api';

export const usePostMutations = () => {
  const queryClient = useQueryClient();
  const onSuccess = () => {
    ['posts', 'activity'].forEach(key => queryClient.invalidateQueries({ queryKey: [key] }));
  };
  return {
    create: useMutation({
      mutationFn: (post: { content: string; visibility: Audience }) => postAPI.create(post),
      onSuccess,
      onError: () => toast.error('No se pudo publicar', { description: 'Tu texto sigue aquí. Inténtalo otra vez.' }),
    }),
    remove: useMutation({
      mutationFn: (id: string) => postAPI.delete(id),
      onSuccess,
      onError: () => toast.error('No se pudo eliminar'),
    }),
  };
};
