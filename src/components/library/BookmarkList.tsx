import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Bookmark as BookmarkIcon, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover } from '@/components/BookCover';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { getPassagePath } from '@/hooks/useBible';
import { getBookmarkPath, useBookmarks } from '@/hooks/useBookmarks';
import { documentAPI, getToken } from '@/services/api';
import { getTitle, type LibraryDocument } from '@/utils/library';

/** The places the user marked. Each one opens the book or the Bible right there */
export const BookmarkList = () => {
  const { bookmarks, isError, refetch, remove } = useBookmarks();
  const { data: documents } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });

  if (isError) {
    return (
      <div className="space-y-3">
        <p>No se pudieron cargar tus marcadores.</p>
        <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
      </div>
    );
  }
  if (getToken() && !bookmarks) return <p role="status" className="text-muted-foreground">Cargando tus marcadores…</p>;
  if (!bookmarks?.length) {
    return (
      <EmptyState title="Todavía no tienes marcadores" action={<Button asChild><Link to="/bible">Ver tus libros</Link></Button>}>
        Mientras lees un libro o la Biblia, toca el marcador para guardar ese lugar y volver a él desde aquí.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {bookmarks.map(({ id, document, chapter_number, position, bible_id, chapter_id, label, text, created_at }) => {
        const book = documents?.find(item => item.id === document);
        const source = !document ? 'La Biblia' : book ? getTitle(book) : 'Libro';
        return (
          <li key={id} className="surface relative flex items-start gap-4">
            {document ? (
              <BookCover id={document} title="" url={book?.cover_url} className="w-14 shrink-0 p-0" />
            ) : (
              <span aria-hidden className="flex aspect-[2/3] w-14 shrink-0 items-center justify-center rounded-l-sm rounded-r-xl bg-ink text-brand">
                <BookmarkIcon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <Link
                to={document ? getBookmarkPath({ document, chapter_number, position }) : getPassagePath(bible_id, chapter_id)}
                className="line-clamp-2 break-words font-medium after:absolute after:inset-0 after:rounded-3xl hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {label}
              </Link>
              <p className="truncate text-sm text-muted-foreground">{source}</p>
              {text && <p className="mt-2 line-clamp-2 break-words text-sm">{text}</p>}
              <p className="mt-2 text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(created_at), { addSuffix: true, locale: es })}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="relative z-10 -mr-2 -mt-2 h-9 w-9 shrink-0"
              aria-label={`Quitar el marcador de ${label}, ${source}`}
              title="Quitar"
              disabled={remove.isPending}
              onClick={() => remove.mutate(id)}
            >
              <Trash2 />
            </Button>
          </li>
        );
      })}
    </ul>
  );
};
