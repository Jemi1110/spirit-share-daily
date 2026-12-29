import { Bell, BellRing, Check } from 'lucide-react';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { Button } from '@/components/ui/button';
import type { Person } from '@/hooks/useSocial';

const joinNames = (names: string[]) => (
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
);

/** "Ana te recuerda leer hoy". Nothing when nobody did */
export const NudgedBy = ({ names, what }: { names: string[]; what: string }) => names.length > 0 && (
  <p className="flex items-start gap-2 rounded-2xl bg-brand/40 px-4 py-3 text-sm text-foreground dark:bg-brand/15">
    <BellRing aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
    {joinNames(names)} te {names.length === 1 ? 'recuerda' : 'recuerdan'} {what}.
  </p>
);

interface PeopleTodayProps {
  label: string;
  /** Said of who already did it */
  doneText: string;
  people: { user: Person; done: boolean; nudged: boolean }[];
  isPending: boolean;
  onNudge: (user: Person) => void;
}

/** Who already did something today, with a button to remind the others */
export const PeopleToday = ({ label, doneText, people, isPending, onNudge }: PeopleTodayProps) => (
  <ul aria-label={label} className="-my-1 max-h-64 divide-y divide-border overflow-y-auto">
    {people.map(({ user, done, nudged }) => (
      <li key={user.id} className="flex min-h-12 items-center gap-3 py-1.5">
        <PersonAvatar name={user.username} url={user.avatar} />
        <span className="min-w-0 flex-1 truncate text-sm"><PersonLink person={user} /></span>
        {done ? (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Check className="h-4 w-4" />{doneText}</span>
        ) : nudged ? (
          <span className="text-sm text-muted-foreground">Se lo recordaste</span>
        ) : (
          <Button variant="outline" size="sm" disabled={isPending} onClick={() => onNudge(user)}>
            <Bell />
            Recordarle
          </Button>
        )}
      </li>
    ))}
  </ul>
);
