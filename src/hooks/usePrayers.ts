import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { prayerAPI } from '@/services/api';
import type { GroupAudience } from '@/utils/audience';

export interface PrayerRequest extends GroupAudience {
  id: string;
  title: string;
  description: string;
  is_answered: boolean;
  prayer_count: number;
  /** Whether the current user already prayed for it */
  has_prayed: boolean;
  created_at: string;
  user: { id: number; username: string; avatar?: string | null };
}

const queryKey = ['prayers'];

export const usePrayers = () => useQuery({
  queryKey,
  queryFn: () => prayerAPI.getAll() as Promise<PrayerRequest[]>,
});

export const usePrayerMutations = () => {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['activity'] });
    return queryClient.invalidateQueries({ queryKey });
  };

  const create = useMutation({
    mutationFn: (data: { title: string; description: string } & Pick<GroupAudience, 'visibility' | 'group'>) => prayerAPI.create(data),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo compartir la petición'),
  });
  const pray = useMutation({
    mutationFn: (id: string) => prayerAPI.markPrayed(id),
    onSuccess: () => {
      toast.success('Gracias por orar');
      return refresh();
    },
    onError: () => toast.error('No se pudo registrar tu oración'),
  });
  const answer = useMutation({
    mutationFn: ({ id, isAnswered }: { id: string; isAnswered: boolean }) => prayerAPI.setAnswered(id, isAnswered),
    onSuccess: (_, { isAnswered }) => {
      if (isAnswered) toast.success('¡Gracias a Dios! Está en «Respondidas»');
      return refresh();
    },
    onError: () => toast.error('No se pudo cambiar la petición'),
  });
  const setAudience = useMutation({
    mutationFn: ({ id, visibility, group }: { id: string } & Pick<GroupAudience, 'visibility' | 'group'>) =>
      prayerAPI.setAudience(id, { visibility, group }),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo cambiar quién la ve'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => prayerAPI.delete(id),
    onSuccess: refresh,
    onError: () => toast.error('No se pudo eliminar la petición'),
  });
  return { create, pray, answer, setAudience, remove };
};
