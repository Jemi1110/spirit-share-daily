import { useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Plus, Users } from 'lucide-react';
import { IconBadge } from '@/components/library/IconBadge';
import { getShelfPicture, STATUS_PICTURES, suggestIcon, tint, type Picture } from '@/components/library/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useGroupMutation, useGroups } from '@/hooks/useGroups';
import { STATUSES, useSetStatus, useShelfMutations, type BookStatus, type Shelf } from '@/hooks/useLibrary';
import { cn } from '@/lib/utils';
import { groupAPI } from '@/services/api';
import { getTitle, type LibraryDocument } from '@/utils/library';

interface SaveBookProps {
  book: LibraryDocument;
  status: BookStatus | '';
  shelves: Shelf[];
  currentUserId: number;
  className?: string;
}

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Shows how a book is saved and, when pressed, where else it can go */
export const SaveBook = ({ book, status, shelves, currentUserId, className }: SaveBookProps) => {
  const picture = status ? STATUS_PICTURES[status] : null;
  const shelf = shelves.find(item => item.books.includes(book.id));
  const Icon = picture?.icon || (shelf ? getShelfPicture(shelf.icon).icon : Plus);
  const label = picture?.name || shelf?.name || 'Guardar';

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${label}. Guardar ${getTitle(book)}`}
        style={picture ? tint(picture.color) : undefined}
        className={cn(
          'flex h-10 w-full items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-[background-color,box-shadow] hover:ring-2 hover:ring-foreground/15 data-[state=open]:ring-2 data-[state=open]:ring-foreground',
          !picture && 'border border-input bg-card',
          focusRing,
          className
        )}
      >
        <Icon aria-hidden className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label={`Guardar ${getTitle(book)}`}
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1.5rem)] space-y-5 overflow-y-auto rounded-3xl p-4 shadow-xl"
      >
        {!book.is_bible && <StatusTiles bookId={book.id} status={status} />}
        <ShelfList bookId={book.id} shelves={shelves} />
        <GroupList book={book} currentUserId={currentUserId} />
      </PopoverContent>
    </Popover>
  );
};

const StatusTiles = ({ bookId, status }: { bookId: string; status: BookStatus | '' }) => {
  const setStatus = useSetStatus();
  return (
    <div role="group" aria-label="Estado" className="grid grid-cols-3 gap-2">
      {STATUSES.map(({ id, name }) => {
        const { icon: Icon, color } = STATUS_PICTURES[id];
        const isOn = status === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isOn}
            onClick={() => setStatus.mutate({ book: bookId, status: isOn ? '' : id })}
            style={tint(color, isOn ? 0.55 : 0.18)}
            className={cn('flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-sm font-medium transition-shadow hover:ring-2 hover:ring-foreground/15', isOn && 'ring-2 ring-foreground hover:ring-foreground', focusRing)}
          >
            <Icon aria-hidden className="h-5 w-5" />
            {name}
          </button>
        );
      })}
    </div>
  );
};

const ShelfList = ({ bookId, shelves }: { bookId: string; shelves: Shelf[] }) => {
  const { save, toggleBook } = useShelfMutations();
  const [name, setName] = useState('');

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || save.isPending) return;
    try {
      const shelf = await save.mutateAsync({ name: name.trim(), icon: suggestIcon(shelves.map(item => item.icon)) });
      setName('');
      toggleBook.mutate({ shelf: shelf.id, book: bookId, isOn: true });
    } catch {
      // The mutation already said so, and the name stays written
    }
  };

  return (
    <Section title="Tus estantes">
      {shelves.map(shelf => (
        <Toggle
          key={shelf.id}
          picture={getShelfPicture(shelf.icon)}
          name={shelf.name}
          isOn={shelf.books.includes(bookId)}
          onChange={isOn => toggleBook.mutate({ shelf: shelf.id, book: bookId, isOn })}
        />
      ))}
      <form onSubmit={create} className="flex gap-2 pt-1.5">
        <Input aria-label="Nombre del nuevo estante" placeholder="Nuevo estante" value={name} maxLength={60} onChange={event => setName(event.target.value)} className="h-10 rounded-full text-sm" />
        <Button type="submit" size="icon" className="shrink-0" aria-label="Crear estante" title="Crear estante" disabled={!name.trim() || save.isPending}><Plus /></Button>
      </form>
    </Section>
  );
};

/** Only what the backend allows: sharing their own or public books, and taking back their own or those of their group */
const GroupList = ({ book, currentUserId }: { book: LibraryDocument; currentUserId: number }) => {
  const { data: groups = [] } = useGroups();
  const toggle = useGroupMutation(
    ({ group, isOn }: { group: string; isOn: boolean }) =>
      (isOn ? groupAPI.addBook(group, book.id) : groupAPI.removeBook(group, book.id)),
    'No se pudo cambiar el grupo'
  );
  const isMine = book.owner.id === currentUserId;
  const allowed = groups
    .map(group => ({ group, isOn: group.books.some(item => item.id === book.id) }))
    .filter(({ group, isOn }) => (isOn ? isMine || group.owner.id === currentUserId : isMine || book.is_public));
  if (book.file_type !== 'epub' || allowed.length === 0) return null;

  const change = (group: { id: string; name: string }, isOn: boolean) => {
    if (!isOn && !window.confirm(`¿Quitar «${getTitle(book)}» del grupo «${group.name}»? También se quitará su plan de lectura.`)) return;
    toggle.mutate({ group: group.id, isOn });
  };

  return (
    <Section title="Leer con tus grupos" hint="Todos en el grupo podrán leerlo.">
      {allowed.map(({ group, isOn }) => (
        <Toggle key={group.id} picture={{ icon: Users, color: 'purple' }} name={group.name} isOn={isOn} disabled={toggle.isPending} onChange={value => change(group, value)} />
      ))}
    </Section>
  );
};

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h3 className="px-1 text-sm font-medium">{title}</h3>
    {hint && <p className="px-1 text-xs text-muted-foreground">{hint}</p>}
    <div className="mt-1.5 space-y-0.5">{children}</div>
  </section>
);

interface ToggleProps {
  picture: Pick<Picture, 'icon' | 'color'>;
  name: string;
  isOn: boolean;
  disabled?: boolean;
  onChange: (isOn: boolean) => void;
}

const Toggle = ({ picture, name, isOn, disabled, onChange }: ToggleProps) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={isOn}
    disabled={disabled}
    onClick={() => onChange(!isOn)}
    className={cn('flex w-full items-center gap-3 rounded-2xl p-1.5 text-left text-sm hover:bg-muted disabled:opacity-50', focusRing)}
  >
    <IconBadge picture={picture} />
    <span className="min-w-0 flex-1 truncate">{name}</span>
    <span aria-hidden className={cn('mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', isOn ? 'border-ink bg-brand text-ink' : 'border-input')}>
      {isOn && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
    </span>
  </button>
);
