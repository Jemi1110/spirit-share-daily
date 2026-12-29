import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { NudgedBy, PeopleToday } from '@/components/home/PeopleToday';
import { Button } from '@/components/ui/button';
import { useDevotionalDay } from '@/hooks/useSocial';

/** "I did my devotional today", seen by friends and the people of the user's groups, who can remind each other */
export const DevotionalToday = () => {
  const { data, setDone, nudge } = useDevotionalDay();
  if (!data) return null;

  const doneCount = data.people.filter(person => person.done).length;

  return (
    <section aria-labelledby="devotional-today" className="surface flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="devotional-today" className="font-medium">Tu devocional de hoy</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.people.length === 0
              ? 'Márcalo cuando termines tu tiempo con Dios.'
              : `${doneCount} de ${data.people.length} de tu gente ya ${doneCount === 1 ? 'lo hizo' : 'lo hicieron'}.`}
          </p>
        </div>
        {data.done && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-ink">
            <Check className="h-5 w-5" />
          </span>
        )}
      </div>

      {!data.done && <NudgedBy names={data.nudged_by} what="hacer tu devocional" />}

      {data.done ? (
        <div className="flex items-center justify-between gap-3">
          <p className="font-medium">¡Hecho! Tu gente lo verá.</p>
          <Button variant="ghost" size="sm" disabled={setDone.isPending} onClick={() => setDone.mutate(false)}>Desmarcar</Button>
        </div>
      ) : (
        <Button variant="brand" size="lg" disabled={setDone.isPending} onClick={() => setDone.mutate(true)}>
          <Check />
          Ya hice mi devocional
        </Button>
      )}

      {data.people.length > 0 ? (
        <PeopleToday
          label="El devocional de tu gente hoy"
          doneText="Lo hizo"
          people={data.people}
          isPending={nudge.isPending}
          onNudge={user => nudge.mutate({ user, kind: 'devotional' })}
        />
      ) : (
        <Link to="/friends" className="group mt-auto flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
          Añade amigos para animarse entre ustedes
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </section>
  );
};
