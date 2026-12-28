import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { biblePlanAPI, getToken } from '@/services/api';
import { BIBLE_PLANS_KEY, type BiblePlan } from '@/utils/biblePlan';

export type BiblePlanData = Pick<BiblePlan, 'group' | 'books' | 'start_date' | 'end_date'>;

/** The Bible reading plans of the user's groups. Each group has one at most */
export const useBiblePlans = () => useQuery({
  queryKey: BIBLE_PLANS_KEY,
  queryFn: () => biblePlanAPI.getAll() as Promise<BiblePlan[]>,
  enabled: !!getToken(),
});

export const useBiblePlanMutations = () => {
  const queryClient = useQueryClient();
  const options = (message: string) => ({
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BIBLE_PLANS_KEY }),
    onError: () => toast.error(message, { description: 'Inténtalo otra vez en un momento.' }),
  });
  return {
    save: useMutation({
      mutationFn: ({ id, data }: { id?: number; data: BiblePlanData }) => (id ? biblePlanAPI.update(id, data) : biblePlanAPI.create(data)),
      ...options('No se pudo guardar el plan'),
    }),
    remove: useMutation({ mutationFn: (id: number) => biblePlanAPI.delete(id), ...options('No se pudo quitar el plan') }),
  };
};
