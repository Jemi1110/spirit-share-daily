import { useId, useState, type FormEvent } from 'react';
import { addDays, format } from 'date-fns';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Group } from '@/hooks/useGroups';
import { useMeetingMutations, type Meeting } from '@/hooks/useMeetings';

const MAX_QUESTIONS = 10;
const INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";
const FIRST_QUESTIONS = [
  '¿Qué te llamó la atención de la lectura?',
  '¿Qué te costó entender?',
  '¿Qué vas a hacer distinto esta semana?',
];

/** The same day and time as the last one, in the next week to come */
const getNextDate = (previous?: Meeting) => {
  let date = previous ? new Date(previous.starts_at) : new Date(new Date().setHours(19, 0, 0, 0));
  do date = addDays(date, 7); while (date.getTime() < Date.now());
  return date;
};

interface MeetingFormProps {
  group: Group;
  /** The one being changed. Without it, a new one is created */
  meeting?: Meeting;
  /** The last one, to repeat its day and place */
  previous?: Meeting;
  onClose: () => void;
}

export const MeetingDialog = (props: MeetingFormProps) => (
  <Dialog open onOpenChange={isOpen => !isOpen && props.onClose()}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" aria-describedby={undefined}>
      <DialogHeader><DialogTitle>{props.meeting ? 'Cambiar la reunión' : 'Próxima reunión'}</DialogTitle></DialogHeader>
      <MeetingForm {...props} />
    </DialogContent>
  </Dialog>
);

const MeetingForm = ({ group, meeting, previous, onClose }: MeetingFormProps) => {
  const id = useId();
  const [startsAt, setStartsAt] = useState(() => format(meeting ? new Date(meeting.starts_at) : getNextDate(previous), INPUT_FORMAT));
  const [place, setPlace] = useState((meeting || previous)?.place || '');
  const [reading, setReading] = useState(meeting?.reading || '');
  // The key stays with each question while others are added or removed
  const [questions, setQuestions] = useState<{ key: string; id?: string; text: string }[]>(() => (meeting
    ? meeting.questions.map(question => ({ key: question.id, id: question.id, text: question.text }))
    : FIRST_QUESTIONS.map(text => ({ key: text, text }))));
  const { save } = useMeetingMutations();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const kept = questions.map(question => ({ id: question.id, text: question.text.trim() })).filter(question => question.text);
    const losesAnswers = meeting?.questions.some(({ id: questionId, answers }) => answers.length > 0 && !kept.some(item => item.id === questionId));
    if (losesAnswers && !window.confirm('Quitaste una pregunta que ya tiene respuestas, y se borrarán. ¿Guardar así?')) return;
    save.mutate({
      id: meeting?.id,
      data: {
        group: group.id,
        starts_at: new Date(startsAt).toISOString(),
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        place: place.trim(),
        reading: reading.trim(),
        questions: kept,
      },
    }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-date`}>Día y hora</Label>
        <Input
          id={`${id}-date`}
          type="datetime-local"
          value={startsAt}
          min={meeting ? undefined : format(new Date(), INPUT_FORMAT)}
          onChange={event => setStartsAt(event.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-place`}>Lugar o enlace de la videollamada</Label>
        <Input id={`${id}-place`} value={place} onChange={event => setPlace(event.target.value)} maxLength={300} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-reading`}>Qué leer antes</Label>
        <Input
          id={`${id}-reading`}
          value={reading}
          onChange={event => setReading(event.target.value)}
          placeholder="Juan 3, o las páginas de un libro"
          maxLength={200}
          list={`${id}-books`}
        />
        <datalist id={`${id}-books`}>{group.books.map(book => <option key={book.id} value={book.name} />)}</datalist>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Preguntas para pensar</legend>
        {questions.map((question, index) => (
          <div key={question.key} className="flex items-center gap-2">
            <Input
              aria-label={`Pregunta ${index + 1}`}
              value={question.text}
              onChange={event => setQuestions(questions.map(item => (item.key === question.key ? { ...item, text: event.target.value } : item)))}
              maxLength={300}
            />
            <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={`Quitar la pregunta ${index + 1}`} title="Quitar" onClick={() => setQuestions(questions.filter(item => item.key !== question.key))}>
              <X />
            </Button>
          </div>
        ))}
        {questions.length < MAX_QUESTIONS && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setQuestions([...questions, { key: `new-${Date.now()}`, text: '' }])}><Plus />Añadir pregunta</Button>
        )}
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!startsAt || save.isPending}>{meeting ? 'Guardar cambios' : 'Avisar al grupo'}</Button>
      </div>
    </form>
  );
};
