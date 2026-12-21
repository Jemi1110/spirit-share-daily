import { useQueries, useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowRight, BookOpen, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { BookCover } from "@/components/BookCover";
import { EmptyState } from "@/components/EmptyState";
import { ActivityFeed } from "@/components/home/ActivityFeed";
import { DevotionalToday } from "@/components/home/DevotionalToday";
import { VerseOfTheDay } from "@/components/home/VerseOfTheDay";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { SeriesRow } from "@/components/series/SeriesRow";
import { ReadingToday } from "@/components/ReadingToday";
import { colorVar } from "@/components/reader/colors";
import { Button } from "@/components/ui/button";
import type { BookDocument } from "@/hooks/useBook";
import { useProfile } from "@/hooks/useProfile";
import { bookHighlightAPI, documentAPI, getToken } from "@/services/api";
import { readingProgressService } from "@/services/readingProgressService";

interface RecentHighlight {
  id: string;
  user_name: string;
  document_id: string;
  highlighted_text: string;
  color: string;
  created_at: string;
}

const MAX_HIGHLIGHTS = 4;
const MAX_BOOKS = 12;

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 6 || hour >= 20) return "Buenas noches";
  return hour < 13 ? "Buenos días" : "Buenas tardes";
};

const Feed = () => {
  const { data: profile } = useProfile();
  const { data: documents, isError } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentAPI.getAll() as Promise<BookDocument[]>,
  });
  const { data: highlights = [] } = useQuery({
    queryKey: ["highlights"],
    queryFn: () => bookHighlightAPI.getAll() as Promise<RecentHighlight[]>,
  });

  const books = documents?.filter(document => document.file_type === "epub") || [];
  const progresses = useQueries({
    queries: books.map(book => ({
      queryKey: ["book-progress", book.id],
      queryFn: () => readingProgressService.loadProgress(book.id, ""),
    })),
  });

  // The last one read goes first
  const shelf = books
    .map((book, index) => {
      const progress = progresses[index].data;
      return { ...book, percent: Math.round(progress?.progress_percentage || 0), lastRead: progress?.last_read_at || "" };
    })
    .sort((a, b) => b.lastRead.localeCompare(a.lastRead));
  const current = shelf[0];
  const others = shelf.slice(1, MAX_BOOKS + 1);

  const latest = [...highlights]
    .filter(highlight => documents?.some(document => document.id === highlight.document_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, MAX_HIGHLIGHTS);

  return (
    <Layout>
      <div className="space-y-10">
        <PageHeader
          title={getToken() && profile ? `${getGreeting()}, ${profile.username}` : getGreeting()}
          description={new Date().toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild><Link to="/bible/read"><BookOpen />Abrir la Biblia</Link></Button>
              {current && <Button variant="outline" asChild><Link to="/bible"><Plus />Añadir un libro</Link></Button>}
            </div>
          }
        />

        <div className={getToken() ? "grid gap-4 lg:grid-cols-[1.5fr_1fr]" : undefined}>
          <VerseOfTheDay />
          <DevotionalToday />
        </div>

        {isError && <p>No se pudo cargar tu biblioteca. Revisa tu conexión y recarga la página.</p>}

        {documents && !current && (
          <EmptyState
            title="Empieza con un libro"
            action={<Button variant="brand" asChild><Link to="/bible"><Plus />Añadir un libro</Link></Button>}
          >
            Sube un EPUB para leerlo, subrayarlo y compartirlo con tu grupo.
          </EmptyState>
        )}

        <div className="space-y-4">
          {current && (
            <section className="surface-ink flex items-center gap-6 sm:gap-8 sm:p-8">
              <BookCover id={current.id} title={current.name} url={current.cover_url} className="hidden w-32 shrink-0 shadow-xl sm:flex" />
              <div className="min-w-0 flex-1">
                <h2 className="line-clamp-2 text-balance text-2xl font-medium tracking-tight lg:text-3xl">{current.name}</h2>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="font-dots text-5xl leading-none text-brand">{current.percent}%</span>
                  <span className="text-paper/75">leído</span>
                </p>
                <div aria-hidden className="mt-4 h-2 overflow-hidden rounded-full bg-paper/15">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${current.percent}%` }} />
                </div>
                <Button variant="brand" size="lg" className="mt-6" asChild>
                  <Link to={`/collaborative-reader/${current.id}`}>
                    {current.lastRead ? "Seguir leyendo" : "Empezar a leer"}
                    <ArrowRight />
                  </Link>
                </Button>
              </div>
            </section>
          )}
          <ReadingToday />
        </div>

        <SeriesRow title="Sigue tu plan devocional" onlyStarted />

        {others.length > 0 && (
          <section aria-labelledby="books-title" className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 id="books-title" className="text-xl font-medium tracking-tight">Tus otros libros</h2>
              <Button variant="ghost" size="sm" asChild><Link to="/bible">Ver biblioteca<ArrowRight /></Link></Button>
            </div>
            {/* The padding leaves room for the focus ring and the cover that rises */}
            <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 py-1.5 [scrollbar-width:none]">
              {others.map(book => (
                <li key={book.id} className="w-24 shrink-0 sm:w-28">
                  <Link
                    to={`/collaborative-reader/${book.id}`}
                    className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <BookCover id={book.id} title={book.name} url={book.cover_url} className="transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none [&>span:first-child]:text-sm" />
                    <p className="mt-2 truncate text-sm font-medium">{book.name}</p>
                    <p className="text-xs text-muted-foreground">{book.percent === 0 ? "Sin empezar" : `${book.percent}% leído`}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ActivityFeed />

        {latest.length > 0 && (
          <section className="space-y-5">
            <h2 className="text-xl font-medium tracking-tight">Últimos subrayados</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {latest.map(highlight => (
                <li key={highlight.id}>
                  <Link
                    to={`/collaborative-reader/${highlight.document_id}?nota=${encodeURIComponent(highlight.id)}`}
                    className="surface flex h-full flex-col justify-between gap-5 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="quote line-clamp-4">
                      <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>
                        {highlight.highlighted_text}
                      </span>
                    </span>
                    <span className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{highlight.user_name}</span> en{" "}
                      {documents?.find(document => document.id === highlight.document_id)?.name},{" "}
                      {formatDistanceToNow(new Date(highlight.created_at), { addSuffix: true, locale: es })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Layout>
  );
};

export default Feed;
