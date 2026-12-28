import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Audience } from '@/utils/audience';
import { userAPI } from '@/services/api';

export const MAX_PINNED = 5;

export interface PinnedBook {
  /** Null when the user can't open it */
  id: string | null;
  name: string;
  author: string;
  cover_url: string | null;
}

interface PinnedBooks {
  books: PinnedBook[];
  /** Only in the user's own */
  visibility?: Audience;
}

/** The books on someone's profile. Without an id, the user's own */
export const usePinnedBooks = (userId?: number) => useQuery({
  queryKey: ['pinned', userId ?? 'own'],
  queryFn: () => userAPI.getPinned(userId) as Promise<PinnedBooks>,
});

export const useChangePinned = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { documents?: string[]; visibility?: Audience }) => userAPI.setPinned(data) as Promise<PinnedBooks>,
    onSuccess: pinned => queryClient.setQueryData(['pinned', 'own'], pinned),
    onError: () => toast.error('No se pudo guardar', { description: 'Inténtalo otra vez en un momento.' }),
  });
};
