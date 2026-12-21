import { useId, useState, type FormEvent } from 'react';
import { addDays } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePlanMutations, usePlans } from '@/hooks/usePlans';
import { formatPlanDate, getToday, getTodayTarget, toDateString } from '@/utils/readingPlan';

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;

interface BookPlanProps {
  documentId: string;
  /** Without a group, it's the reader's personal plan */
  groupId?: string;
  canEdit: boolean;
  /** How much of the book has been read. Taken from the plan when missing. */
  percent?: number;
}

/** The plan to finish a book, with what to read today */
export const BookPlan = ({ documentId, groupId = null, canEdit, percent }: BookPlanProps) => {
  const { data: plans } = usePlans();
  const { save, remove } = usePlanMutations();
  const [isEditing, setIsEditing] = useState(false);
  const id = useId();

  if (!plans) return null;
  const plan = plans.find(({ document, group }) => document === documentId && group === groupId);

  if (isEditing) {
    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      save.mutate({
        document: documentId,
        group: groupId,
        start_date: getToday(),
        end_date: String(new FormData(event.currentTarget).get('end')),
        start_percentage: Math.min(99, Math.floor(percent ?? 0)),
      }, { onSuccess: () => setIsEditing(false) });
    };
    return (
      <form onSubmit={handleSubmit} className="space-y-2 text-sm">
        <Label htmlFor={id}>¿Para qué día quieres terminarlo?</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={id}
            type="date"
            name="end"
            required
            min={getToday()}
            max={toDateString(addDays(new Date(), MAX_DAYS))}
            defaultValue={plan?.end_date || toDateString(addDays(new Date(), DEFAULT_DAYS))}
            className="w-auto"
          />
          <Button type="submit" disabled={save.isPending}>Guardar</Button>
          <Button type="button" variant="ghost" onClick={() => setIsEditing(false)}>Cancelar</Button>
        </div>
      </form>
    );
  }

  if (!plan) {
    if (!canEdit) return null;
    return (
      <Button variant="ghost" size="sm" className="-ml-3" onClick={() => setIsEditing(true)}>
        <CalendarDays />
        {groupId ? 'Crear plan para el grupo' : 'Crear un plan de lectura'}
      </Button>
    );
  }

  const target = getTodayTarget(plan);
  const isUpToDate = (percent ?? plan.progress) >= target;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <p className="flex items-start gap-2">
        <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <span>
          Terminar el {formatPlanDate(plan.end_date)}.{' '}
          <span className="font-medium">{isUpToDate ? 'Vas al día.' : `Hoy: llega al ${target}%.`}</span>
        </span>
      </p>
      {canEdit && (
        <div className="-ml-3 flex sm:ml-0">
          <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)}>Cambiar</Button>
          <Button variant="ghost" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(plan.id)}>Quitar plan</Button>
        </div>
      )}
    </div>
  );
};
