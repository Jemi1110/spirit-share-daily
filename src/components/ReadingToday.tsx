import { subDays } from 'date-fns';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NudgedBy, PeopleToday } from '@/components/home/PeopleToday';
import { useBiblePlans } from '@/hooks/useBiblePlans';
import { usePlans } from '@/hooks/usePlans';
import { useChangeGoal, useReadingSummary } from '@/hooks/useReadingTime';
import { useDevotionalDay } from '@/hooks/useSocial';
import { cn } from '@/lib/utils';
import { formatChapters, getPlanDay, getPlanName } from '@/utils/biblePlan';
import { getToday, getTodayTarget, toDateString } from '@/utils/readingPlan';

const GOALS = [5, 10, 15, 20, 30, 45, 60];
const WEEK_DAYS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const WEEK_DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Daily goal, the week, the streak and whether the user's people read today */
export const ReadingToday = () => {
  const { data: summary } = useReadingSummary();
  const changeGoal = useChangeGoal();
  const { data: social, nudge } = useDevotionalDay();
  if (!summary) return null;

  const today = getToday();
  const goal = summary.goal_minutes;
  const seconds = summary.days.find(day => day.date === today)?.seconds || 0;
  const minutes = Math.floor(seconds / 60);
  const isMet = seconds >= goal * 60;
  const week = Array.from({ length: 7 }, (_, index) => subDays(new Date(), 6 - index));

  return (
    <section aria-labelledby="reading-today" className="surface flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <h2 id="reading-today" className="font-medium">{isMet ? 'Meta de hoy cumplida' : 'Tu meta de hoy'}</h2>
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
      {social && minutes === 0 && <NudgedBy names={social.read_nudged_by} what="leer hoy" />}
      <p className="flex items-baseline gap-2">
        <span className="font-dots text-6xl leading-none">{minutes}</span>
        <span className="text-muted-foreground">de {goal} minutos</span>
      </p>
      <ol className="flex justify-between">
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
      <Link
        to="/stats"
        className={cn(
          'group flex items-center justify-between gap-4 rounded-2xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          summary.streak > 0 ? 'bg-brand text-ink' : 'bg-muted'
        )}
      >
        {summary.streak > 0 ? (
          <span className="flex items-center gap-3">
            <span className="font-dots text-4xl leading-none">{summary.streak}</span>
            <span className="text-sm font-medium">{summary.streak === 1 ? 'día de racha' : 'días de racha'}</span>
          </span>
        ) : <span className="text-sm">Cumple tu meta hoy y empieza una racha</span>}
        <span className="flex shrink-0 items-center gap-1 text-sm underline-offset-4 group-hover:underline">
          Tu lectura<ArrowRight aria-hidden className="h-4 w-4" />
        </span>
      </Link>
      {social && social.people.length > 0 && (
        <PeopleToday
          label="La lectura de tu gente hoy"
          doneText="Ya leyó"
          people={social.people.map(({ user, read, read_nudged }) => ({ user, done: read, nudged: read_nudged }))}
          isPending={nudge.isPending}
          onNudge={user => nudge.mutate({ user, kind: 'reading' })}
        />
      )}
    </section>
  );
};

/** What the plans to finish a book, or to read the Bible with a group, ask for today. Nothing when there are none */
export const ReadingPlans = () => {
  const { data: plans = [] } = usePlans();
  const { data: biblePlans = [] } = useBiblePlans();
  // Those to come and those already finished are only in the group
  const current = biblePlans.map(plan => ({ plan, ...getPlanDay(plan) })).filter(({ plan, day, total }) => day >= 1 && plan.read.length < total);
  if (plans.length === 0 && current.length === 0) return null;

  return (
    <section aria-labelledby="reading-plans" className="surface">
      <h2 id="reading-plans" className="font-medium">Tus planes</h2>
      <ul className="-mx-3 mt-2">
        {current.map(({ plan, today, pending }) => {
          const left = today.filter(id => !plan.read.includes(id));
          const next = left.length > 0 ? left : pending;
          return (
            <li key={`bible-${plan.id}`}>
              <Link
                to={`/groups/${plan.group}#plan`}
                className="flex items-center justify-between gap-4 rounded-2xl px-3 py-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{getPlanName(plan.books)}</span>
                  <span className="block truncate text-xs text-muted-foreground">{plan.group_name}</span>
                </span>
                <span className={cn('max-w-[60%] shrink-0 truncate rounded-full px-2.5 py-1 text-xs font-medium', next.length === 0 ? 'bg-brand text-ink' : 'bg-muted')}>
                  {next.length === 0 ? 'Al día' : `${left.length > 0 ? 'Hoy' : 'Pendiente'}: ${formatChapters(left.length > 0 ? left : pending.slice(0, 1))}`}
                </span>
              </Link>
            </li>
          );
        })}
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
    </section>
  );
};
