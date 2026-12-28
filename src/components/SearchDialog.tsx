import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover } from '@/components/BookCover';
import { IconBadge } from '@/components/library/IconBadge';
import { getShelfPicture } from '@/components/library/icons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useGroups } from '@/hooks/useGroups';
import { useShelves } from '@/hooks/useLibrary';
import { usePeopleSearch } from '@/hooks/useSocial';
import { documentAPI } from '@/services/api';
import { plural } from '@/utils/format';
import { getTitle, includesWords, matches, type LibraryDocument } from '@/utils/library';

const SEARCH_DELAY_MS = 300;
const MAX_BOOKS = 8;

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Finds books, shelves, groups and people from any page */
export const SearchDialog = ({ open, onOpenChange }: SearchDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex h-[min(40rem,calc(100dvh-2rem))] max-w-xl flex-col gap-0 overflow-hidden p-0">
      <SearchPanel onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
);

const SearchPanel = ({ onClose }: { onClose: () => void }) => {
  const [text, setText] = useState('');
  const [peopleText, setPeopleText] = useState('');
  const { data: documents = [] } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });
  const { data: shelves = [] } = useShelves();
  const { data: groups = [] } = useGroups();
  const { data: people = [], isFetching } = usePeopleSearch(peopleText);

  // Only people are looked up in the server: the rest is already here
  useEffect(() => {
    const timer = window.setTimeout(() => setPeopleText(text), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const query = text.trim();
  const books = query ? documents.filter(book => matches(book, query)) : [];
  const foundShelves = query ? shelves.filter(shelf => includesWords(shelf.name, query)) : [];
  const foundGroups = query ? groups.filter(group => includesWords(group.name, query)) : [];
  const foundPeople = query.length >= 2 ? people : [];
  const isWaiting = query.length >= 2 && (isFetching || peopleText !== text);
  const isEmpty = !books.length && !foundShelves.length && !foundGroups.length && !foundPeople.length;

  return (
    <>
      <div className="space-y-4 border-b border-border px-6 pb-5 pt-6">
        <DialogTitle>Buscar</DialogTitle>
        <DialogDescription className="sr-only">Libros, autores, estantes, grupos y personas</DialogDescription>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar"
            placeholder="Un libro, un autor, un grupo o una persona"
            autoComplete="off"
            autoFocus
            value={text}
            onChange={event => setText(event.target.value)}
            className="h-12 rounded-full pl-11"
          />
        </div>
      </div>
      <div aria-live="polite" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {!query && <p className="px-3 text-muted-foreground">Escribe el título de un libro, su autor, o el nombre de un estante, un grupo o una persona.</p>}
        {query && isEmpty && <p className="px-3 text-muted-foreground">{isWaiting ? 'Buscando…' : `No encontramos nada con «${query}».`}</p>}
        <Results title="Libros" isShown={books.length > 0}>
          {books.slice(0, MAX_BOOKS).map(book => (
            <Result key={book.id} to={`/books/${book.id}`} name={getTitle(book)} detail={book.author} onClick={onClose}>
              <BookCover id={book.id} title="" url={book.cover_url} className="w-9 shrink-0 p-0" />
            </Result>
          ))}
        </Results>
        <Results title="Estantes" isShown={foundShelves.length > 0}>
          {foundShelves.map(shelf => (
            <Result key={shelf.id} to={`/bible?estante=${shelf.id}`} name={shelf.name} detail={plural(shelf.books.length, 'libro', 'libros')} onClick={onClose}>
              <IconBadge picture={getShelfPicture(shelf.icon)} />
            </Result>
          ))}
        </Results>
        <Results title="Grupos" isShown={foundGroups.length > 0}>
          {foundGroups.map(group => (
            <Result key={group.id} to={`/groups/${group.id}`} name={group.name} detail={plural(group.members.length, 'persona', 'personas')} onClick={onClose}>
              <IconBadge picture={{ icon: Users, color: 'purple' }} />
            </Result>
          ))}
        </Results>
        <Results title="Personas" isShown={foundPeople.length > 0}>
          {foundPeople.map(person => (
            <Result key={person.id} to={`/people/${person.id}`} name={person.username} onClick={onClose}>
              <PersonAvatar name={person.username} url={person.avatar} />
            </Result>
          ))}
        </Results>
      </div>
    </>
  );
};

const Results = ({ title, isShown, children }: { title: string; isShown: boolean; children: ReactNode }) => (isShown ? (
  <section aria-label={title}>
    <h3 className="mb-1 px-3 text-sm text-muted-foreground">{title}</h3>
    <ul>{children}</ul>
  </section>
) : null);

const Result = ({ to, name, detail, onClick, children }: { to: string; name: string; detail?: string; onClick: () => void; children: ReactNode }) => (
  <li>
    <Link to={to} onClick={onClick} className="flex items-center gap-3 rounded-2xl px-3 py-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      {children}
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
      </span>
    </Link>
  </li>
);
