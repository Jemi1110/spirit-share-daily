import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getToken, readingTimeAPI } from '@/services/api';
import { getToday } from '@/utils/readingPlan';

export interface ReadingSummary {
  goal_minutes: number;
  streak: number;
  /** The last 7 days with some reading, most recent first */
  days: { date: string; seconds: number; is_goal_met: boolean }[];
}

const queryKey = ['reading-time'];

export const useReadingSummary = () => useQuery({
  queryKey,
  queryFn: () => readingTimeAPI.getSummary(getToday()) as Promise<ReadingSummary>,
  enabled: !!getToken(),
});

export const useChangeGoal = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (minutes: number) => readingTimeAPI.setGoal(getToday(), minutes) as Promise<ReadingSummary>,
    onSuccess: summary => queryClient.setQueryData(queryKey, summary),
    onError: () => toast.error('No se pudo cambiar la meta', { description: 'Inténtalo otra vez en un momento.' }),
  });
};

const TICK_SECONDS = 5;
const SAVE_EVERY_SECONDS = 30;
const MAX_SECONDS_PER_SAVE = 600; // Same limit as the backend

// Long enough to read a full screen without touching anything
const IDLE_MS = 2 * 60_000;

const ACTIVITY_EVENTS = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'touchmove'];

/** Counts the time really spent reading: with the book in view and the reader still there */
export const useTrackReadingTime = (isReading: boolean) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isReading || !getToken()) return;
    let lastActivity = Date.now();
    let pending = 0;
    let isSaving = false;

    const handleActivity = () => {
      lastActivity = Date.now();
    };

    const save = async () => {
      if (isSaving || pending === 0 || !getToken()) return;
      const seconds = Math.min(pending, MAX_SECONDS_PER_SAVE);
      const today = getToday();
      const isMet = (summary?: ReadingSummary) => !!summary?.days.some(day => day.date === today && day.is_goal_met);
      const previous = queryClient.getQueryData<ReadingSummary>(queryKey);

      isSaving = true;
      pending -= seconds;
      try {
        const summary = await readingTimeAPI.log(today, seconds) as ReadingSummary;
        queryClient.setQueryData(queryKey, summary);
        if (previous && !isMet(previous) && isMet(summary)) {
          toast.success('¡Meta de hoy cumplida!', {
            description: summary.streak > 1 ? `Llevas ${summary.streak} días seguidos.` : undefined,
          });
        }
      } catch {
        pending += seconds; // Goes with the next save
      } finally {
        isSaving = false;
      }
    };

    const tick = () => {
      if (document.hidden || Date.now() - lastActivity > IDLE_MS) return;
      pending += TICK_SECONDS;
      if (pending >= SAVE_EVERY_SECONDS) save();
    };
    const handleVisibility = () => {
      if (document.hidden) save();
      else handleActivity();
    };

    const interval = setInterval(tick, TICK_SECONDS * 1000);
    ACTIVITY_EVENTS.forEach(name => window.addEventListener(name, handleActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      ACTIVITY_EVENTS.forEach(name => window.removeEventListener(name, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      save();
    };
  }, [isReading, queryClient]);
};
