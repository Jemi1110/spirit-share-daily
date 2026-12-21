import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getToken, libraryAPI, shelfAPI } from '@/services/api';

export type BookStatus = 'want' | 'reading' | 'finished';

export const STATUSES: { id: BookStatus; name: string; group: string }[] = [
  { id: 'reading', name: 'Leyendo', group: 'Leyendo' },
  { id: 'want', name: 'Por leer', group: 'Por leer' },
  { id: 'finished', name: 'Leído', group: 'Leídos' },
];

export interface LibraryEntry {
  document: string;
  /** Empty when they haven't started it or said anything about it */
  status: BookStatus | '';
  percentage: number;
  last_read_at: string | null;
}

export interface Shelf {
  id: string;
  name: string;
  icon: string;
  books: string[];
}

const libraryKey = ['library'];
const shelvesKey = ['shelves'];

/** Progress and status of each book, by the id of its document */
export const useLibrary = () => useQuery({
  queryKey: libraryKey,
  queryFn: () => libraryAPI.getAll() as Promise<LibraryEntry[]>,
  enabled: !!getToken(),
  select: entries => new Map(entries.map(entry => [entry.document, entry])),
});

export const useShelves = () => useQuery({
  queryKey: shelvesKey,
  queryFn: () => shelfAPI.getAll() as Promise<Shelf[]>,
  enabled: !!getToken(),
});

/** `apply` shows the change right away. Afterwards, the server's answer always replaces it */
const useLibraryMutation = <T, R, D = never>(
  queryKey: string[],
  mutationFn: (value: T) => Promise<R>,
  message: string,
  apply?: (item: D, value: T) => D
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (value: T) => {
      if (!apply) return;
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<D[]>(queryKey, items => items?.map(item => apply(item, value)));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
    onError: () => toast.error(message, { description: 'Inténtalo otra vez en un momento.' }),
  });
};

export const useSetStatus = () => useLibraryMutation(
  libraryKey,
  ({ book, status }: { book: string; status: BookStatus | '' }) => libraryAPI.setStatus(book, status),
  'No se pudo cambiar el estado del libro',
  (entry: LibraryEntry, { book, status }) => (entry.document === book ? { ...entry, status } : entry)
);

export const useShelfMutations = () => ({
  /** Creates a shelf, or changes the one with that id */
  save: useLibraryMutation(
    shelvesKey,
    ({ id, ...data }: { id?: string; name: string; icon: string }) =>
      (id ? shelfAPI.update(id, data) : shelfAPI.create(data)) as Promise<Shelf>,
    'No se pudo guardar el estante'
  ),
  remove: useLibraryMutation(shelvesKey, (id: string) => shelfAPI.delete(id), 'No se pudo eliminar el estante'),
  toggleBook: useLibraryMutation(
    shelvesKey,
    ({ shelf, book, isOn }: { shelf: string; book: string; isOn: boolean }) =>
      (isOn ? shelfAPI.addBook(shelf, book) : shelfAPI.removeBook(shelf, book)),
    'No se pudo cambiar el estante',
    (item: Shelf, { shelf, book, isOn }) => {
      if (item.id !== shelf) return item;
      const others = item.books.filter(id => id !== book);
      return { ...item, books: isOn ? [...others, book] : others };
    }
  ),
});
