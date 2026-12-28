import { useState } from 'react';
import { subDays } from 'date-fns';
import { History, LayoutGrid, Library, List, Pencil, Search, Trash2, Upload, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { LibraryShelf } from '@/components/LibraryShelf';
import { getShelfPicture, STATUS_PICTURES } from '@/components/library/icons';
import { LibraryFilters, type LibraryFilter } from '@/components/library/LibraryFilters';
import { EditBookDialog, ShelfDialog } from '@/components/library/LibraryDialogs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { STATUSES, useLibrary, useShelfMutations, useShelves, type Shelf } from '@/hooks/useLibrary';
import { cn } from '@/lib/utils';
import { getToken } from '@/services/api';
import { matches, SORTS, sortBooks, type LibraryDocument, type Sort } from '@/utils/library';

const SORT_KEY = 'library_sort';
const VIEW_KEY = 'library_view';
const RECENT_DAYS = 30;

interface BookCollectionProps {
  documents: LibraryDocument[];
  currentUserId: number | undefined;
  onOpen: (document: LibraryDocument) => void;
  onShare: (document: LibraryDocument) => void;
  onDelete: (document: LibraryDocument) => void;
}

const getSavedSort = (): Sort => {
  const saved = localStorage.getItem(SORT_KEY);
  return saved && saved in SORTS ? saved as Sort : 'recent';
};

/** The books, by status or shelf, with their search and order */
export const BookCollection = ({ documents, currentUserId, onOpen, onShare, onDelete }: BookCollectionProps) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: entries } = useLibrary();
  const { data: shelves = [] } = useShelves();
  const { remove } = useShelfMutations();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(getSavedSort);
  const [isList, setIsList] = useState(localStorage.getItem(VIEW_KEY) === 'list');
  const [editing, setEditing] = useState<LibraryDocument | null>(null);
  const [shelfForm, setShelfForm] = useState<{ shelf?: Shelf } | null>(null);

  if (documents.length === 0) {
    return (
      <EmptyState title="Tu biblioteca está vacía">
        Sube un libro en EPUB para leerlo y subrayarlo, o una Biblia en XML o JSON. También se aceptan PDF y TXT.
      </EmptyState>
    );
  }

  const shared = currentUserId === undefined ? [] : documents.filter(document => document.owner.id !== currentUserId);
  const uploaded = documents.filter(document => document.owner.id === currentUserId);
  const recentSince = subDays(new Date(), RECENT_DAYS);
  const opened = documents.filter(document => {
    const lastRead = entries?.get(document.id)?.last_read_at;
    return !!lastRead && new Date(lastRead) >= recentSince;
  });
  const filters: LibraryFilter[] = [
    ...(getToken() ? [
      { id: 'recientes', name: 'Abiertos hace poco', picture: { icon: History, color: 'yellow' as const }, books: opened, isActivity: true },
      { id: 'subidos', name: 'Subidos por ti', picture: { icon: Upload, color: 'green' as const }, books: uploaded, isActivity: true },
    ] : []),
    ...(shared.length > 0 ? [{ id: 'compartidos', name: 'De otras personas', picture: { icon: Users, color: 'purple' as const }, books: shared, isActivity: true }] : []),
    { id: '', name: 'Todos', picture: { icon: Library, color: 'orange' }, books: documents },
    ...(getToken() ? STATUSES.map(status => ({
      id: status.id,
      name: status.group,
      picture: STATUS_PICTURES[status.id],
      books: documents.filter(document => !document.is_bible && entries?.get(document.id)?.status === status.id),
    })) : []),
    ...shelves.map(shelf => ({
      id: shelf.id,
      name: shelf.name,
      picture: getShelfPicture(shelf.icon),
      books: documents.filter(document => shelf.books.includes(document.id)),
    })),
  ];
  // A shelf that was deleted, or an old link, shows everything
  const filter = filters.find(item => item.id === searchParams.get('estante')) || filters.find(item => item.id === '')!;
  const shelf = shelves.find(item => item.id === filter.id);
  const shown = sortBooks(filter.books.filter(document => matches(document, search)), sort, entries);

  const selectFilter = (id: string) => setSearchParams(id ? { estante: id } : {}, { replace: true });
  const changeSort = (value: Sort) => {
    localStorage.setItem(SORT_KEY, value);
    setSort(value);
  };
  const changeView = (value: boolean) => {
    localStorage.setItem(VIEW_KEY, value ? 'list' : 'grid');
    setIsList(value);
  };
  const removeShelf = (item: Shelf) => {
    if (!window.confirm(`¿Eliminar el estante «${item.name}»? Los libros seguirán en tu biblioteca.`)) return;
    remove.mutate(item.id, { onSuccess: () => selectFilter('') });
  };

  return (
    <section aria-label="Tus libros" className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-10">
      <LibraryFilters filters={filters} selectedId={filter.id} onSelect={selectFilter} onNewShelf={getToken() ? () => setShelfForm({}) : undefined} />

      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-60">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar en tus libros"
              placeholder="Buscar por título o autor"
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="h-11 rounded-full pl-11"
            />
          </div>
          <select
            aria-label="Ordenar por"
            value={sort}
            onChange={event => changeSort(event.target.value as Sort)}
            className="h-11 min-w-0 flex-1 rounded-full border border-input bg-card px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none"
          >
            {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <div role="group" aria-label="Vista" className="flex rounded-full border border-input p-0.5">
            {[{ name: 'Cuadrícula', value: false, icon: LayoutGrid }, { name: 'Lista', value: true, icon: List }].map(view => (
              <Button
                key={view.name}
                variant="ghost"
                size="icon"
                className={cn('h-[2.375rem] w-[2.375rem]', isList === view.value && 'bg-muted')}
                aria-label={view.name}
                title={view.name}
                aria-pressed={isList === view.value}
                onClick={() => changeView(view.value)}
              >
                <view.icon />
              </Button>
            ))}
          </div>
        </div>

        {shelf && (
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-2 min-w-0 break-words text-xl font-medium tracking-tight">{shelf.name}</h2>
            <Button variant="outline" size="sm" onClick={() => setShelfForm({ shelf })}><Pencil />Editar</Button>
            <Button variant="ghost" size="sm" disabled={remove.isPending} onClick={() => removeShelf(shelf)}><Trash2 />Eliminar</Button>
          </div>
        )}

        {shown.length > 0 ? (
          <LibraryShelf
            documents={shown}
            entries={entries}
            shelves={shelves}
            currentUserId={currentUserId}
            isList={isList}
            onOpen={onOpen}
            getActions={document => ({
              onEdit: () => setEditing(document),
              onShare: () => onShare(document),
              onDelete: () => onDelete(document),
            })}
          />
        ) : (
          <p role="status" className="py-8 text-center text-muted-foreground">
            {search.trim()
              ? `No hay libros que coincidan con «${search.trim()}».`
              : 'Aquí no hay libros todavía. Usa el botón que está debajo de cada libro para guardarlo aquí.'}
          </p>
        )}
      </div>

      {editing && <EditBookDialog book={editing} onClose={() => setEditing(null)} />}
      {shelfForm && <ShelfDialog {...shelfForm} shelves={shelves} onSaved={saved => selectFilter(saved.id)} onClose={() => setShelfForm(null)} />}
    </section>
  );
};
