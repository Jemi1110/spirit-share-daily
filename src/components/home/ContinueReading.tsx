import { ArrowRight, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover } from '@/components/BookCover';
import { Button } from '@/components/ui/button';
import { getBiblePosition, getPassagePath } from '@/hooks/useBible';
import type { LibraryEntry } from '@/hooks/useLibrary';
import { getTitle, type LibraryDocument } from '@/utils/library';

interface ContinueReadingProps {
  /** Undefined when they aren't in the middle of any */
  book: LibraryDocument | undefined;
  entry: LibraryEntry | undefined;
}

/** Where the user left off, in their book and in the Bible */
export const ContinueReading = ({ book, entry }: ContinueReadingProps) => {
  const position = getBiblePosition();
  const biblePath = getPassagePath(position.bibleId, position.chapterId);
  const reference = position.reference || 'Génesis 1';
  const percentage = entry?.percentage || 0;

  if (!book) {
    return (
      <section aria-labelledby="continue-reading" className="surface-ink sm:p-8">
        <p className="text-sm text-paper/70">La Biblia</p>
        <h2 id="continue-reading" className="mt-1 font-serif text-5xl leading-none sm:text-6xl">{reference}</h2>
        <div className="mt-8 flex flex-wrap gap-2">
          <Button variant="brand" size="lg" asChild>
            <Link to={biblePath}>{position.reference ? 'Seguir leyendo' : 'Empezar a leer'}<ArrowRight /></Link>
          </Button>
          <Button variant="ghost" size="lg" asChild className="text-paper hover:bg-paper/10 hover:text-paper">
            <Link to="/bible"><Plus />Elegir un libro</Link>
          </Button>
        </div>
      </section>
    );
  }

  const title = getTitle(book);
  return (
    <section aria-labelledby="continue-reading" className="surface-ink sm:p-8">
      <div className="flex items-center gap-5 sm:gap-8">
        <BookCover
          id={book.id}
          title={title}
          author={book.author}
          url={book.cover_url}
          className="w-24 shrink-0 p-3 pl-5 shadow-xl sm:w-36 [&>span:first-child]:text-sm sm:[&>span:first-child]:text-xl"
        />
        <div className="min-w-0 flex-1">
          <h2 id="continue-reading" className="line-clamp-2 text-balance break-words text-xl font-medium tracking-tight sm:text-3xl">
            <Link to={`/books/${book.id}`} className="rounded underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">{title}</Link>
          </h2>
          {book.author && <p className="mt-1 truncate text-paper/70">{book.author}</p>}
          <p className="mt-4 flex items-center gap-3 text-sm text-paper/70">
            <span aria-hidden className="h-1.5 max-w-48 flex-1 overflow-hidden rounded-full bg-paper/15">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${percentage}%` }} />
            </span>
            {percentage}% leído
          </p>
          <Button variant="brand" className="mt-5" asChild>
            <Link to={`/collaborative-reader/${book.id}`}>Seguir leyendo<ArrowRight /></Link>
          </Button>
        </div>
      </div>
      <Link
        to={biblePath}
        className="group mt-6 flex items-center justify-between gap-4 rounded-2xl bg-paper/10 px-4 py-3 transition-colors hover:bg-paper/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="min-w-0 truncate">
          <span className="text-sm text-paper/70">{position.reference ? 'Sigue en la Biblia' : 'Empieza la Biblia'}</span>{' '}
          <span className="ml-1 font-medium">{reference}</span>
        </span>
        <ArrowRight aria-hidden className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
};
