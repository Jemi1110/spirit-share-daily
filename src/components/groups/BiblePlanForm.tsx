import { useId, useState, type FormEvent } from 'react';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useBiblePlanMutations } from '@/hooks/useBiblePlans';
import { BIBLE_SECTIONS } from '@/utils/bibleCanon';
import { getChapters, getEndDate, PLAN_IDEAS, type BiblePlan } from '@/utils/biblePlan';
import { plural } from '@/utils/format';
import { getToday, toDateString } from '@/utils/readingPlan';

const MAX_DAYS = 366;

interface BiblePlanDialogProps {
  groupId: string;
  /** The one being changed. Without it, a new one is created */
  plan?: BiblePlan;
  onClose: () => void;
}

export const BiblePlanDialog = (props: BiblePlanDialogProps) => (
  <Dialog open onOpenChange={isOpen => !isOpen && props.onClose()}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" aria-describedby={undefined}>
      <DialogHeader><DialogTitle>{props.plan ? 'Cambiar el plan' : 'Leer la Biblia juntos'}</DialogTitle></DialogHeader>
      <BiblePlanForm {...props} />
    </DialogContent>
  </Dialog>
);

const getPace = (chapters: number, days: number) => {
  const perDay = chapters / days;
  if (perDay < 1) return 'menos de uno al día';
  return Number.isInteger(perDay) ? `${perDay} al día` : `${Math.floor(perDay)} o ${Math.ceil(perDay)} al día`;
};

const BiblePlanForm = ({ groupId, plan, onClose }: BiblePlanDialogProps) => {
  const id = useId();
  // The books are told apart by their ids together: "MAT,MRK"
  const [books, setBooks] = useState((plan?.books || PLAN_IDEAS[0].books).join());
  const [start, setStart] = useState(plan?.start_date || getToday());
  const [end, setEnd] = useState(plan?.end_date || getEndDate(getToday(), PLAN_IDEAS[0].days));
  const { save } = useBiblePlanMutations();

  const bookIds = books.split(',');
  const chapters = getChapters(bookIds).length;
  const days = start && end ? differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 : 0;
  // A chapter a day, when it's one book
  const getDays = (value: string) =>
    PLAN_IDEAS.find(idea => idea.books.join() === value)?.days || getChapters(value.split(',')).length;

  const chooseBooks = (value: string) => {
    setBooks(value);
    if (start) setEnd(getEndDate(start, getDays(value)));
  };
  const chooseStart = (value: string) => {
    // The plan moves, and lasts the same
    if (value && days > 0) setEnd(getEndDate(value, days));
    setStart(value);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const losesRead = plan?.progress.length && plan.books.some(book => !bookIds.includes(book));
    if (losesRead && !window.confirm('Se quitará lo que ya leyeron de los libros que salen del plan. ¿Guardar así?')) return;
    save.mutate({ id: plan?.id, data: { group: groupId, books: bookIds, start_date: start, end_date: end } }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-books`}>Qué leer</Label>
        <select
          id={`${id}-books`}
          value={books}
          onChange={event => chooseBooks(event.target.value)}
          className="h-12 w-full rounded-2xl border border-input bg-muted px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <optgroup label="Planes">
            {PLAN_IDEAS.map(idea => <option key={idea.name} value={idea.books.join()}>{idea.name}</option>)}
          </optgroup>
          {BIBLE_SECTIONS.map(section => {
            const others = section.books.filter(book => !PLAN_IDEAS.some(idea => idea.books.join() === book.id));
            return (
              <optgroup key={section.name} label={section.name}>
                {others.map(book => <option key={book.id} value={book.id}>{book.name}</option>)}
              </optgroup>
            );
          })}
        </select>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-start`}>Empieza</Label>
          <Input id={`${id}-start`} type="date" value={start} onChange={event => chooseStart(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-end`}>Termina</Label>
          <Input
            id={`${id}-end`}
            type="date"
            value={end}
            min={start}
            max={start && toDateString(addDays(parseISO(start), MAX_DAYS))}
            onChange={event => setEnd(event.target.value)}
            required
          />
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {days > 0 && `${plural(chapters, 'capítulo', 'capítulos')} en ${plural(days, 'día', 'días')}: ${getPace(chapters, days)}.`}
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={days < 1 || save.isPending}>{plan ? 'Guardar cambios' : 'Empezar el plan'}</Button>
      </div>
    </form>
  );
};
