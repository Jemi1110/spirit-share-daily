import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, getToken, partnerAPI, seriesAPI } from '@/services/api';

/** An organization that publishes for everyone, Strahan included */
export interface Partner {
  id: string;
  name: string;
  about: string;
  website: string;
  logo: string | null;
  /** Whether the current user can publish in its name */
  can_publish: boolean;
}

/** A devotional of several days */
export interface Series {
  id: string;
  title: string;
  description: string;
  cover: string | null;
  partner: Partner;
  day_count: number;
  read_count: number;
}

export interface SeriesDay {
  number: number;
  title: string;
  /** The passage to read, if it has one: "JHN", 3 and "16-18" */
  book: string;
  chapter: number | null;
  verses: string;
  content: string;
  is_read: boolean;
}

export interface SeriesDetail extends Series {
  days: SeriesDay[];
}

const retry = (failures: number, error: Error) => !(error instanceof ApiError) && failures < 2;

export const usePartners = () => useQuery({
  queryKey: ['partners'],
  queryFn: () => partnerAPI.getAll() as Promise<Partner[]>,
  enabled: !!getToken(),
});

export const usePartner = (id: string) => useQuery({
  queryKey: ['partners', id],
  queryFn: () => partnerAPI.getById(id) as Promise<Partner>,
  retry,
});

export const useSeriesList = () => useQuery({
  queryKey: ['series'],
  queryFn: () => seriesAPI.getAll() as Promise<Series[]>,
});

export const useSeries = (id: string) => useQuery({
  queryKey: ['series', id],
  queryFn: () => seriesAPI.getById(id) as Promise<SeriesDetail>,
  retry,
});

export const useReadDay = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ day, isRead }: { day: number; isRead: boolean }) => seriesAPI.setRead(id, day, isRead) as Promise<SeriesDetail>,
    onSuccess: series => {
      queryClient.setQueryData(['series', id], series);
      queryClient.invalidateQueries({ queryKey: ['series'], exact: true });
    },
    onError: () => toast.error('No se pudo guardar tu avance', { description: 'Inténtalo otra vez en un momento.' }),
  });
};
