import { useId, useState } from 'react';
import { BookPlus, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BiblePlanDialog } from '@/components/groups/BiblePlanForm';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { getBiblePosition, getPassagePath, useChaptersRead } from '@/hooks/useBible';
import { useBiblePlanMutations, useBiblePlans } from '@/hooks/useBiblePlans';
import type { Group } from '@/hooks/useGroups';
import { useMeetings } from '@/hooks/useMeetings';
import { useScrollToHash } from '@/hooks/useScrollToHash';
import { getChapterName } from '@/utils/bibleCanon';
import { getPlanDay, getPlanName, type BiblePlan } from '@/utils/biblePlan';
import { plural } from '@/utils/format';
import { formatPlanDate } from '@/utils/readingPlan';

const MAX_PENDING = 10;

interface GroupBiblePlanProps {
  group: Group;
  currentUserId: number | undefined;
}

/** What the group reads of the Bible today, and how each one is doing */
export const GroupBiblePlan = ({ group, currentUserId }: GroupBiblePlanProps) => {
  const { data: plans, isError, refetch } = useBiblePlans();
  const { isFetched } = useMeetings(group.id); // They go above
  const [isEditing, setIsEditing] = useState(false);
  const section = useScrollToHash<HTMLElement>('#plan', !!plans && isFetched);
  const isLeader = currentUserId === group.owner.id;

  if (isError && !plans) {
    return (
      <section className="surface space-y-3">
        <p>No se pudo cargar el plan de lectura.</p>
        <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
      </section>
    );
  }
  const plan = plans?.find(item => item.group === group.id);
  if (!plans || (!plan && !isLeader)) return null;

  return (
    <section ref={section} aria-labelledby="bible-plan-title" className="scroll-mt-24 space-y-4">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 id="bible-plan-title" className="text-xl font-medium tracking-tight">Biblia en grupo</h2>
        {!plan && <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}><BookPlus />Elegir plan</Button>}
      </div>
      {plan
        ? <PlanCard plan={plan} group={group} currentUserId={currentUserId} onEdit={() => setIsEditing(true)} />
        : <p className="text-muted-foreground">Lean los mismos capítulos cada día, a su paso y en la versión que prefieran.</p>}
      {isEditing && <BiblePlanDialog groupId={group.id} plan={plan} onClose={() => setIsEditing(false)} />}
    </section>
  );
};

const PlanCard = ({ plan, group, currentUserId, onEdit }: GroupBiblePlanProps & { plan: BiblePlan; onEdit: () => void }) => {
  const { remove } = useBiblePlanMutations();
  const { day, totalDays, total, dueBefore, dueToday, today, pending } = getPlanDay(plan);
  const isLeader = currentUserId === group.owner.id;
  const hasFinished = plan.read.length >= total;

  const countOf = (userId: number) =>
    (userId === currentUserId ? plan.read.length : plan.progress.find(item => item.user === userId)?.count || 0);
  // Of the others only how many they've read is known, not which ones
  const getStatus = (count: number) => {
    if (count >= total) return 'Terminó';
    if (day < 1) return '';
    if (count < dueBefore) return 'Se pone al día';
    return dueToday > dueBefore && count >= dueToday ? 'Ya leyó hoy' : 'Al día';
  };
  const getOwnStatus = () => {
    if (hasFinished) return 'Terminaste';
    if (day < 1) return '';
    if (pending.length > 0) return `Te ${pending.length === 1 ? 'falta' : 'faltan'} ${pending.length}`;
    return today.length > 0 && today.every(id => plan.read.includes(id)) ? 'Ya leíste hoy' : 'Al día';
  };
  const getDates = () => {
    if (day < 1) return `Empieza el ${formatPlanDate(plan.start_date)} y termina el ${formatPlanDate(plan.end_date)}.`;
    if (day > totalDays) return `Terminó el ${formatPlanDate(plan.end_date)}.`;
    return `Día ${day} de ${totalDays}. Termina el ${formatPlanDate(plan.end_date)}.`;
  };

  return (
    <div className="surface space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-balance text-2xl font-medium tracking-tight">{getPlanName(plan.books)}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{getDates()}</p>
        </div>
        {isLeader && (
          <div className="-mr-2 -mt-1 flex shrink-0">
            <Button variant="ghost" size="icon" aria-label="Cambiar el plan" title="Cambiar" onClick={onEdit}><Pencil /></Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Quitar el plan"
              title="Quitar"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm('¿Quitar el plan? Se borrará el avance de todo el grupo en él. No se puede deshacer.')) remove.mutate(plan.id);
              }}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </div>

      {hasFinished && <p className="font-medium">Terminaste el plan. ¡Bien hecho!</p>}
      {!hasFinished && day >= 1 && day <= totalDays && (
        <div>
          <h4 className="font-medium">Lectura de hoy</h4>
          {today.length > 0
            ? <ChapterList chapters={today} read={plan.read} />
            : <p className="mt-1 text-muted-foreground">Hoy no toca ningún capítulo.</p>}
        </div>
      )}
      {!hasFinished && pending.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer rounded text-sm font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Te {pending.length === 1 ? 'queda' : 'quedan'} {plural(pending.length, 'capítulo', 'capítulos')} de días anteriores
          </summary>
          <ChapterList chapters={pending.slice(0, MAX_PENDING)} read={plan.read} />
          {pending.length > MAX_PENDING && <p className="mt-1 text-sm text-muted-foreground">y {pending.length - MAX_PENDING} más, que verás al ir marcando estos.</p>}
        </details>
      )}

      <ul className="space-y-3 border-t border-border pt-5 text-sm">
        {[...group.members].sort((a, b) => Number(b.id === currentUserId) - Number(a.id === currentUserId)).map(member => {
          const count = countOf(member.id);
          const isYou = member.id === currentUserId;
          return (
            <li key={member.id} className="flex items-center gap-3">
              <PersonAvatar name={member.username} url={member.avatar} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium">{isYou ? 'Tú' : member.username}</span>
                  <span className="shrink-0 text-muted-foreground">{isYou ? getOwnStatus() : getStatus(count)}</span>
                </span>
                <span className="mt-1.5 flex items-center gap-3">
                  <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-foreground dark:bg-brand" style={{ width: `${(count / total) * 100}%` }} />
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{count} de {total}</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Each one opens in the reader, and can be marked here by those who read on paper */
const ChapterList = ({ chapters, read }: { chapters: string[]; read: string[] }) => {
  const id = useId();
  const { setRead } = useChaptersRead();
  const { bibleId } = getBiblePosition();
  return (
    <ul className="mt-2">
      {chapters.map(chapterId => (
        <li key={chapterId} className="flex items-center gap-3 py-1.5">
          <Checkbox
            id={`${id}-${chapterId}`}
            className="h-6 w-6 rounded-lg"
            aria-label={`${getChapterName(chapterId)}, leído`}
            checked={read.includes(chapterId)}
            onCheckedChange={checked => setRead.mutate({ chapterId, isRead: checked === true })}
          />
          <Link
            to={getPassagePath(bibleId, chapterId)}
            className="rounded text-lg underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {getChapterName(chapterId)}
          </Link>
        </li>
      ))}
    </ul>
  );
};
