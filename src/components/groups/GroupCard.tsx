import { BookOpen, CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover } from '@/components/BookCover';
import { PersonAvatar } from '@/components/PersonAvatar';
import { useBiblePlans } from '@/hooks/useBiblePlans';
import type { Group, GroupActivity } from '@/hooks/useGroups';
import { getPlanName } from '@/utils/biblePlan';
import { plural } from '@/utils/format';
import { formatPlanDate, getTodayTarget, type ReadingPlan } from '@/utils/readingPlan';

const MAX_FACES = 4;
const MAX_COVERS = 4;

/** How far the group is on average. Whoever hasn't opened the book counts as 0% */
const getAverage = (group: Group, activity: GroupActivity | undefined, bookId: string) => {
  const total = activity?.progress.filter(item => item.document === bookId).reduce((sum, item) => sum + item.percentage, 0) || 0;
  return Math.round(total / group.members.length);
};

interface GroupCardProps {
  group: Group;
  activity: GroupActivity | undefined;
  plans: ReadingPlan[];
}

export const GroupCard = ({ group, activity, plans }: GroupCardProps) => {
  const plan = plans.find(item => item.group === group.id && item.progress < 100);
  // The book with a plan or, without one, the one they have read the most
  const book = group.books.find(item => item.id === plan?.document)
    || [...group.books].sort((a, b) => getAverage(group, activity, b.id) - getAverage(group, activity, a.id))[0];
  const average = book ? getAverage(group, activity, book.id) : 0;
  const target = plan && getTodayTarget(plan);
  const { data: biblePlans } = useBiblePlans();
  const biblePlan = biblePlans?.find(item => item.group === group.id);

  return (
    <Link
      to={`/groups/${group.id}`}
      className="surface flex h-full flex-col gap-5 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>
        <h3 className="break-words text-xl font-medium tracking-tight">{group.name}</h3>
        {group.description && <span className="mt-1 line-clamp-2 break-words text-muted-foreground">{group.description}</span>}
      </span>

      {book ? (
        <span className="flex items-end gap-4">
          <span className="flex shrink-0 -space-x-8">
            {[book, ...group.books.filter(item => item !== book)].slice(0, MAX_COVERS).map((item, index) => (
              <span key={item.id} className="relative w-14" style={{ zIndex: MAX_COVERS - index }}>
                <BookCover id={item.id} title="" url={item.cover_url} className="p-2 shadow-md" />
              </span>
            ))}
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="block truncate font-medium">{book.name}</span>
            <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <span className="block h-full rounded-full bg-foreground" style={{ width: `${average}%` }} />
            </span>
            <span className="mt-1.5 block text-muted-foreground">El grupo va por el {average}%</span>
          </span>
        </span>
      ) : !biblePlan && (
        <span className="rounded-2xl border border-dashed border-input p-4 text-sm text-muted-foreground">
          Todavía no tienen libro. Entra y añade el primero.
        </span>
      )}

      {biblePlan && (
        <span className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-2.5 text-sm">
          <BookOpen aria-hidden className="h-4 w-4 shrink-0" />
          <span><span className="font-medium">{getPlanName(biblePlan.books)}.</span> Hasta el {formatPlanDate(biblePlan.end_date)}.</span>
        </span>
      )}
      {plan && (
        <span className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-2.5 text-sm">
          <CalendarDays aria-hidden className="h-4 w-4 shrink-0" />
          <span>
            <span className="font-medium">{plan.progress >= target! ? 'Vas al día.' : `Hoy: llega al ${target}%.`}</span>{' '}
            Terminan el {formatPlanDate(plan.end_date)}.
          </span>
        </span>
      )}

      <span className="mt-auto flex items-center gap-3">
        <span aria-hidden className="flex -space-x-2">
          {group.members.slice(0, MAX_FACES).map(member => (
            <PersonAvatar key={member.id} name={member.username} url={member.avatar} className="ring-2 ring-card" />
          ))}
        </span>
        <span className="text-sm text-muted-foreground">
          {plural(group.members.length, 'miembro', 'miembros')}, {plural(group.books.length, 'libro', 'libros')}
        </span>
      </span>
    </Link>
  );
};
