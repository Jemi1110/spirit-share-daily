import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { BookCover } from "@/components/BookCover";
import { ActivityFeed } from "@/components/home/ActivityFeed";
import { ContinueReading } from "@/components/home/ContinueReading";
import { DevotionalToday } from "@/components/home/DevotionalToday";
import { HighlightToRemember } from "@/components/home/HighlightToRemember";
import { VerseOfTheDay } from "@/components/home/VerseOfTheDay";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { ReadingPlans, ReadingToday } from "@/components/ReadingToday";
import { SeriesRow } from "@/components/series/SeriesRow";
import { Button } from "@/components/ui/button";
import { useLibrary, type LibraryEntry } from "@/hooks/useLibrary";
import { useProfile } from "@/hooks/useProfile";
import { cn } from "@/lib/utils";
import { documentAPI, getToken } from "@/services/api";
import { getCurrentBook, getTitle, sortBooks, type LibraryDocument } from "@/utils/library";

const MAX_BOOKS = 12;

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 6 || hour >= 20) return "Buenas noches";
  return hour < 13 ? "Buenos días" : "Buenas tardes";
};

/** A place in the page. Takes no room when what's inside has nothing to show */
const Slot = ({ className, children }: { className: string; children: ReactNode }) => (
  <div className={cn("min-w-0 empty:hidden", className)}>{children}</div>
);

const Feed = () => {
  const isLoggedIn = !!getToken();
  const { data: profile } = useProfile();
  const { data: documents, isError: hasNoDocuments } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });
  const { data: entries, isError: hasNoEntries } = useLibrary();
  const isError = hasNoDocuments || hasNoEntries;
  const isLoading = !isError && (!documents || (isLoggedIn && !entries));

  const current = getCurrentBook(documents || [], entries);
  const others = sortBooks(documents || [], "recent", entries).filter(book => {
    const entry = entries?.get(book.id);
    if (book.file_type !== "epub" || book.is_bible || book.id === current?.id || entry?.status === "finished") return false;
    // Public books are everybody's: only the ones they've shown interest in
    return !isLoggedIn || !book.is_public || book.owner.id === profile?.id || !!entry?.status;
  }).slice(0, MAX_BOOKS);

  return (
    <Layout>
      <div className="space-y-6 md:space-y-8">
        <PageHeader
          title={isLoggedIn && profile ? `${getGreeting()}, ${profile.username}` : getGreeting()}
          description={new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
        />

        {isError && <p>No se pudo cargar tu biblioteca. Revisa tu conexión y recarga la página.</p>}

        {/* On a phone the two columns become one, in the order of the numbers */}
        <div className={cn("flex flex-col gap-4", isLoggedIn && "lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-start")}>
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            <Slot className="order-1">
              {isLoading
                ? <div role="status" aria-label="Cargando tu lectura" className="surface-ink h-72 animate-pulse" />
                : <ContinueReading book={current} entry={current && entries?.get(current.id)} />}
            </Slot>
            <Slot className="order-4"><VerseOfTheDay /></Slot>
            <Slot className="order-6 mt-6"><SeriesRow title="Sigue tu plan devocional" onlyStarted /></Slot>
            <Slot className="order-7 mt-6">
              {(others.length > 0 || current) && <OtherBooks title={isLoggedIn ? "Tus otros libros" : "Libros para empezar"} books={others} entries={entries} />}
            </Slot>
            <Slot className="order-9 mt-6"><ActivityFeed /></Slot>
          </div>
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            <Slot className="order-2"><DevotionalToday /></Slot>
            <Slot className="order-3"><ReadingToday /></Slot>
            <Slot className="order-5"><ReadingPlans /></Slot>
            <Slot className="order-8"><HighlightToRemember /></Slot>
          </div>
        </div>
      </div>
    </Layout>
  );
};

interface OtherBooksProps {
  title: string;
  books: LibraryDocument[];
  entries: Map<string, LibraryEntry> | undefined;
}

const OtherBooks = ({ title, books, entries }: OtherBooksProps) => (
  <section aria-labelledby="books-title" className="space-y-4">
    <div className="flex items-center justify-between gap-4">
      <h2 id="books-title" className="text-xl font-medium tracking-tight">{title}</h2>
      <Button variant="ghost" size="sm" asChild><Link to="/bible">Ver biblioteca<ArrowRight /></Link></Button>
    </div>
    {/* The padding leaves room for the focus ring and the cover that rises */}
    <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 py-1.5 [scrollbar-width:none]">
      {books.map(book => {
        const percentage = entries?.get(book.id)?.percentage || 0;
        return (
          <li key={book.id} className="w-24 shrink-0 sm:w-28">
            <Link
              to={`/collaborative-reader/${book.id}`}
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BookCover id={book.id} title={getTitle(book)} url={book.cover_url} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none [&>span:first-child]:text-sm" />
              <p className="mt-2 truncate text-sm font-medium">{getTitle(book)}</p>
              <p className="text-xs text-muted-foreground">{percentage === 0 ? "Sin empezar" : `${percentage}% leído`}</p>
            </Link>
          </li>
        );
      })}
      <li className="w-24 shrink-0 sm:w-28">
        <Link
          to="/bible"
          className="flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input p-3 text-center text-sm font-medium text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus aria-hidden className="h-5 w-5" />
          Añadir un libro
        </Link>
      </li>
    </ul>
  </section>
);

export default Feed;
