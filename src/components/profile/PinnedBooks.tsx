import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { Link } from "react-router-dom";
import { AudienceMenu } from "@/components/AudienceMenu";
import { BookCover } from "@/components/BookCover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_PINNED, useChangePinned, usePinnedBooks, type PinnedBook } from "@/hooks/usePinnedBooks";
import { documentAPI } from "@/services/api";
import { getTitle, matches, type LibraryDocument } from "@/utils/library";

const gridClass = "mt-5 grid grid-cols-3 gap-4 sm:grid-cols-5";

const Book = ({ book }: { book: PinnedBook }) => {
  const title = getTitle(book);
  const cover = (
    <BookCover id={book.id || book.name} title={title} author={book.author} url={book.cover_url} className="p-2.5 pl-4 shadow-md [&>span:first-child]:text-sm" />
  );
  if (!book.id) return <span role="img" aria-label={title} title={title} className="block">{cover}</span>;
  return (
    <Link to={`/books/${book.id}`} aria-label={title} title={title} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">
      {cover}
    </Link>
  );
};

/** The books someone else chose to show. Nothing when there are none, or they're not for the user */
export const PinnedBooks = ({ userId }: { userId: number }) => {
  const { data } = usePinnedBooks(userId);
  if (!data || data.books.length === 0) return null;
  return (
    <section aria-labelledby="pinned" className="surface">
      <h2 id="pinned" className="font-medium">Libros fijados</h2>
      <ul className={gridClass}>
        {data.books.map((book, index) => <li key={book.id || `${book.name}-${index}`}><Book book={book} /></li>)}
      </ul>
    </section>
  );
};

/** The user's own, with places to add more and who can see them */
export const OwnPinnedBooks = () => {
  const { data, isError, refetch } = usePinnedBooks();
  const change = useChangePinned();
  const [isChoosing, setIsChoosing] = useState(false);
  const books = data?.books || [];
  const ids = books.flatMap(book => book.id || []);

  return (
    <section aria-labelledby="pinned" className="surface">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 id="pinned" className="font-medium">Libros fijados</h2>
        {data?.visibility && (
          <AudienceMenu value={data.visibility} disabled={change.isPending} onChange={visibility => change.mutate({ visibility })} />
        )}
      </div>
      {isError && !data && (
        <div className="mt-4 space-y-3">
          <p>No se pudieron cargar.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Intentar otra vez</Button>
        </div>
      )}
      {data && (
        <ul className={gridClass}>
          {books.map(book => (
            <li key={book.id} className="relative">
              <Book book={book} />
              <Button
                size="icon"
                disabled={change.isPending}
                onClick={() => change.mutate({ documents: ids.filter(id => id !== book.id) })}
                aria-label={`Quitar ${getTitle(book)}`}
                title="Quitar"
                className="absolute -right-2 -top-2 h-8 w-8 rounded-full ring-4 ring-card"
              >
                <X />
              </Button>
            </li>
          ))}
          {Array.from({ length: MAX_PINNED - books.length }, (_, index) => (
            <li key={index}>
              <button
                type="button"
                disabled={change.isPending}
                onClick={() => setIsChoosing(true)}
                className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 rounded-l-sm rounded-r-xl border border-dashed border-input px-2 text-center text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus aria-hidden className="h-5 w-5" />Elegir un libro
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={isChoosing} onOpenChange={setIsChoosing}>
        <DialogContent className="flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Elegir un libro</DialogTitle></DialogHeader>
          <BookChooser
            pinned={ids}
            onChoose={id => {
              setIsChoosing(false);
              change.mutate({ documents: [...ids, id] });
            }}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
};

const BookChooser = ({ pinned, onChoose }: { pinned: string[]; onChoose: (id: string) => void }) => {
  const [search, setSearch] = useState("");
  const { data: documents } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });
  const books = documents?.filter(book => !pinned.includes(book.id) && matches(book, search.trim()));

  return (
    <>
      <Input type="search" aria-label="Buscar en tu biblioteca" placeholder="Título o autor" value={search} onChange={event => setSearch(event.target.value)} />
      <ul className="-mx-3 min-h-0 flex-1 overflow-y-auto">
        {books?.map(book => (
          <li key={book.id}>
            <button
              type="button"
              onClick={() => onChoose(book.id)}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <BookCover id={book.id} title="" url={book.cover_url} className="w-9 shrink-0 p-0" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{getTitle(book)}</span>
                {book.author && <span className="block truncate text-sm text-muted-foreground">{book.author}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {books?.length === 0 && <p className="text-muted-foreground">{search ? "No hay libros con ese nombre." : "No quedan libros por elegir en tu biblioteca."}</p>}
    </>
  );
};
