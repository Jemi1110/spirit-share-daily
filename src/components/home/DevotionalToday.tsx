import { ArrowRight, Bell, BellRing, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { Button } from '@/components/ui/button';
import { useDevotionalDay } from '@/hooks/useSocial';

const joinNames = (names: string[]) => (
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
);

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

      {data.nudged_by.length > 0 && !data.done && (
        <p className="flex items-start gap-2 rounded-2xl bg-brand/40 px-4 py-3 text-sm text-foreground dark:bg-brand/15">
          <BellRing aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {joinNames(data.nudged_by)} te {data.nudged_by.length === 1 ? 'recuerda' : 'recuerdan'} hacer tu devocional.
        </p>
      )}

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
        <ul aria-label="Tu gente hoy" className="-my-1 max-h-64 divide-y divide-border overflow-y-auto">
          {data.people.map(({ user, done, nudged }) => (
            <li key={user.id} className="flex min-h-12 items-center gap-3 py-1.5">
              <PersonAvatar name={user.username} url={user.avatar} />
              <span className="min-w-0 flex-1 truncate text-sm"><PersonLink person={user} /></span>
              {done ? (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Check className="h-4 w-4" />Lo hizo</span>
              ) : nudged ? (
                <span className="text-sm text-muted-foreground">Se lo recordaste</span>
              ) : (
                <Button variant="outline" size="sm" disabled={nudge.isPending} onClick={() => nudge.mutate(user)}>
                  <Bell />
                  Recordarle
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Link to="/friends" className="group mt-auto flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
          Añade amigos para animarse entre ustedes
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </section>
  );
};
