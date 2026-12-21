import { subDays } from 'date-fns';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePlans } from '@/hooks/usePlans';
import { useChangeGoal, useReadingSummary } from '@/hooks/useReadingTime';
import { cn } from '@/lib/utils';
import { getToday, getTodayTarget, toDateString } from '@/utils/readingPlan';

const GOALS = [5, 10, 15, 20, 30, 45, 60];
const WEEK_DAYS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const WEEK_DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Daily goal, streak and what the reading plans ask for today */
export const ReadingToday = () => {
  const { data: summary } = useReadingSummary();
  const { data: plans = [] } = usePlans();
  const changeGoal = useChangeGoal();
  if (!summary) return null;

  const today = getToday();
  const goal = summary.goal_minutes;
  const seconds = summary.days.find(day => day.date === today)?.seconds || 0;
  const minutes = Math.floor(seconds / 60);
  const isMet = seconds >= goal * 60;
  const week = Array.from({ length: 7 }, (_, index) => subDays(new Date(), 6 - index));

  return (
    <section aria-label="Tu lectura de hoy" className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.4fr_0.8fr_1.4fr]">
      <div className="surface flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-medium">{isMet ? 'Meta de hoy cumplida' : 'Tu meta de hoy'}</h2>
          <select
            aria-label="Meta diaria"
            value={goal}
            disabled={changeGoal.isPending}
            onChange={event => changeGoal.mutate(Number(event.target.value))}
            className="-mt-1.5 h-9 rounded-full border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {[...new Set([...GOALS, goal])].sort((a, b) => a - b).map(option => (
              <option key={option} value={option}>{option} min al día</option>
            ))}
          </select>
        </div>
        <p className="flex items-baseline gap-2">
          <span className="font-dots text-6xl leading-none">{minutes}</span>
          <span className="text-muted-foreground">de {goal} minutos</span>
        </p>
        <ol className="mt-auto flex justify-between">
          {week.map(date => {
            const day = summary.days.find(item => item.date === toDateString(date));
            const status = day?.is_goal_met ? 'meta cumplida' : `${Math.floor((day?.seconds || 0) / 60)} minutos`;
            return (
              <li key={toDateString(date)} className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full bg-muted',
                    day?.is_goal_met && 'bg-brand text-ink',
                    toDateString(date) === today && 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                  )}
                >
                  {day?.is_goal_met && <Check className="h-4 w-4" />}
                </span>
                <span aria-hidden>{WEEK_DAYS[date.getDay()]}</span>
                <span className="sr-only">{WEEK_DAY_NAMES[date.getDay()]}: {status}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className={cn('flex flex-col justify-between gap-6', summary.streak > 0 ? 'surface-brand' : 'surface')}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-medium">Tu racha</h2>
          <Link to="/stats" className="text-sm underline underline-offset-4 opacity-75 hover:opacity-100">Ver más</Link>
        </div>
        <p>
          <span className="block font-dots text-7xl leading-none">{summary.streak}</span>
          <span className="mt-2 block text-sm">
            {summary.streak === 0 ? 'Cumple tu meta hoy para empezarla' : summary.streak === 1 ? 'día cumplido' : 'días seguidos'}
          </span>
        </p>
      </div>

      <div className="surface md:col-span-2 xl:col-span-1">
        <h2 className="font-medium">Tus planes</h2>
        {plans.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            Abre un libro y, en el índice, elige para qué día quieres terminarlo. Aquí verás cuánto te toca cada día.
          </p>
        )}
        <ul className="-mx-3 mt-2">
          {plans.map(plan => {
            const target = getTodayTarget(plan);
            const isUpToDate = plan.progress >= target;
            return (
              <li key={plan.id}>
                <Link
                  to={`/collaborative-reader/${plan.document}${plan.group ? `?grupo=${plan.group}` : ''}`}
                  className="flex items-center justify-between gap-4 rounded-2xl px-3 py-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{plan.document_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {plan.group_name || 'Plan personal'}, vas en el {Math.round(plan.progress)}%
                    </span>
                  </span>
                  <span className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium',
                    isUpToDate ? 'bg-brand text-ink' : 'bg-muted'
                  )}>
                    {isUpToDate ? 'Al día' : `Hoy: ${target}%`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
