import { differenceInCalendarDays, startOfYear } from 'date-fns';
import { Feather, HandHeart, NotebookPen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { WritingKind } from '@/hooks/useWritings';

export type Sharing = WritingKind | 'prayer';

// One a day, the same for everybody
const QUESTIONS = [
  '¿Qué pasaje te acompañó esta semana?',
  '¿Por qué das gracias hoy?',
  '¿Qué te costó entender y ahora ves distinto?',
  '¿Quién te enseñó algo sobre la fe sin decir una palabra?',
  '¿Qué estás aprendiendo a esperar?',
  '¿Qué versículo le dirías a un amigo cansado?',
  '¿Dónde viste bondad en estos días?',
  '¿Qué oración tuya tuvo respuesta?',
  '¿Qué libro te cambió la manera de orar?',
  '¿Qué te da paz cuando no hay respuestas?',
  '¿A quién necesitas perdonar, y qué te ayudaría?',
  '¿Qué parte de la Biblia lees cuando tienes miedo?',
];

const getQuestion = () => QUESTIONS[differenceInCalendarDays(new Date(), startOfYear(new Date())) % QUESTIONS.length];

/** The question of the day, and what can be shared */
export const ShareSomething = ({ onShare }: { onShare: (kind: Sharing, question?: string) => void }) => {
  const question = getQuestion();
  return (
    <section aria-labelledby="question" className="surface-ink sm:p-8">
      <p className="text-sm text-paper/75">Pregunta de hoy</p>
      <h2 id="question" className="mt-2 max-w-2xl text-balance font-serif text-3xl leading-tight sm:text-4xl">{question}</h2>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="brand" onClick={() => onShare('devotionals', question)}><NotebookPen />Responder</Button>
        <Button className="bg-paper/10 text-paper hover:bg-paper/20" onClick={() => onShare('prayer')}><HandHeart />Pedir oración</Button>
        <Button className="bg-paper/10 text-paper hover:bg-paper/20" onClick={() => onShare('blog')}><Feather />Escribir un artículo</Button>
      </div>
    </section>
  );
};
