import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Audience } from '@/utils/audience';
import { ApiError, activityAPI, devotionalDayAPI, friendAPI, getToken } from '@/services/api';
import { getToday } from '@/utils/readingPlan';

export interface Person {
  id: number;
  username: string;
  avatar?: string | null;
}

export interface Friendship {
  id: number;
  user: Person;
}

interface Friends {
  friends: Friendship[];
  /** Requests waiting for the user's answer */
  received: Friendship[];
  sent: Friendship[];
}

export const useFriends = () => useQuery({
  queryKey: ['friends'],
  queryFn: () => friendAPI.getAll() as Promise<Friends>,
  enabled: !!getToken(),
});

export const usePeopleSearch = (query: string) => useQuery({
  queryKey: ['people', query.trim()],
  queryFn: () => friendAPI.search(query.trim()) as Promise<Person[]>,
  enabled: !!getToken() && query.trim().length >= 2,
  staleTime: 30_000,
});

export const useFriendActions = () => {
  const queryClient = useQueryClient();
  const options = (errorMessage: string) => ({
    onSuccess: () => {
      // Friends see each other's devotional and activity
      ['friends', 'devotional-day', 'activity'].forEach(key => queryClient.invalidateQueries({ queryKey: [key] }));
    },
    onError: (error: Error) => toast.error(
      error instanceof ApiError && error.status === 404 ? 'No encontramos a esa persona' : errorMessage
    ),
  });
  return {
    add: useMutation({ mutationFn: (username: string) => friendAPI.add(username), ...options('No se pudo enviar la solicitud') }),
    accept: useMutation({ mutationFn: (id: number) => friendAPI.accept(id), ...options('No se pudo aceptar la solicitud') }),
    remove: useMutation({ mutationFn: (id: number) => friendAPI.remove(id), ...options('No se pudo quitar') }),
  };
};

export interface DevotionalDay {
  done: boolean;
  /** Friends and people of the user's groups */
  people: { user: Person; done: boolean; nudged: boolean }[];
  /** Who reminded the user today */
  nudged_by: string[];
}

const REFRESH_INTERVAL_MS = 60_000;

/** Whether the user and their people did their devotional today */
export const useDevotionalDay = () => {
  const today = getToday();
  const queryClient = useQueryClient();
  const queryKey = ['devotional-day', today];
  const query = useQuery({
    queryKey,
    queryFn: () => devotionalDayAPI.get(today) as Promise<DevotionalDay>,
    enabled: !!getToken(),
    refetchInterval: REFRESH_INTERVAL_MS,
  });
  const onError = () => toast.error('No se pudo guardar', { description: 'Revisa tu conexión e inténtalo otra vez.' });
  const update = (summary: DevotionalDay) => {
    queryClient.setQueryData(queryKey, summary);
    queryClient.invalidateQueries({ queryKey: ['activity'] });
  };

  const setDone = useMutation({
    mutationFn: (done: boolean) => devotionalDayAPI.set(today, done) as Promise<DevotionalDay>,
    onSuccess: update,
    onError,
  });
  const nudge = useMutation({
    mutationFn: (user: Person) => devotionalDayAPI.nudge(today, user.id) as Promise<DevotionalDay>,
    onSuccess: (summary, user) => {
      update(summary);
      toast.success(`Le recordaste a ${user.username} su devocional`);
    },
    onError,
  });
  return { ...query, setDone, nudge };
};

export interface ActivityEvent {
  type: 'devotional_day' | 'chapter' | 'highlight' | 'note' | 'bible_highlight' | 'bible_note' | 'devotional' | 'blog' | 'prayer' | 'post';
  user: { id: number; username: string; avatar?: string | null };
  created_at: string;
  id?: string;
  chapter_id?: string;
  bible_id?: string;
  /** "Juan 3:16" */
  reference?: string;
  document_id?: string;
  document_title?: string;
  text?: string;
  color?: string;
  has_audio?: boolean;
  /** Who can see a post */
  visibility?: Audience;
}

/** What friends and the people of the user's groups did lately. With an id, only what that person did */
export const useActivity = (userId?: number, isEnabled = true) => useQuery({
  queryKey: ['activity', userId ?? 'all'],
  queryFn: () => activityAPI.getAll(userId) as Promise<ActivityEvent[]>,
  enabled: isEnabled && !!getToken(),
  refetchInterval: REFRESH_INTERVAL_MS,
});
