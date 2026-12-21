import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getToken, planAPI } from '@/services/api';
import type { ReadingPlan } from '@/utils/readingPlan';

const queryKey = ['plans'];

export const usePlans = () => useQuery({
  queryKey,
  queryFn: () => planAPI.getAll() as Promise<ReadingPlan[]>,
  enabled: !!getToken(),
});

export type NewPlan = Pick<ReadingPlan, 'document' | 'group' | 'start_date' | 'end_date' | 'start_percentage'>;

export const usePlanMutations = () => {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey });
  const showError = (message: string) => () => toast.error(message, { description: 'Inténtalo otra vez en un momento.' });

  const save = useMutation({
    mutationFn: (plan: NewPlan) => planAPI.create(plan),
    onSettled,
    onError: showError('No se pudo guardar el plan'),
  });
  const remove = useMutation({
    mutationFn: (id: number) => planAPI.delete(id),
    onSettled,
    onError: showError('No se pudo quitar el plan'),
  });
  return { save, remove };
};
