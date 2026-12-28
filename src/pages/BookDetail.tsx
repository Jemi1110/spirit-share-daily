import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Bookmark } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookCover } from "@/components/BookCover";
import { BookPlan } from "@/components/BookPlan";
import { EmptyState } from "@/components/EmptyState";
import Layout from "@/components/Layout";
import { BookMenu } from "@/components/library/BookMenu";
import { EditBookDialog } from "@/components/library/LibraryDialogs";
import { SaveBook } from "@/components/library/SaveBook";
import { colorVar } from "@/components/reader/colors";
import { Button } from "@/components/ui/button";
import { useBookActions } from "@/hooks/useBookActions";
import { getBookmarkPath, useBookmarks } from "@/hooks/useBookmarks";
import { useGroups } from "@/hooks/useGroups";
import { useLibrary, useShelves } from "@/hooks/useLibrary";
import { useOwnBookHighlights } from "@/hooks/useOwnBookHighlights";
import { useProfile } from "@/hooks/useProfile";
import { documentAPI, getToken } from "@/services/api";
import { formatDate, plural } from "@/utils/format";
import { canOpen, getTitle, type LibraryDocument } from "@/utils/library";

const MAX_HIGHLIGHTS = 4;

const formatSize = (bytes: number) => (bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / 1024 / 1024).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`);

/** Everything about one book: what it is, how far they are and what they marked in it */
const BookDetail = () => {
  const { bookId } = useParams();
  // From the list: asking for one by its id would add the user to a book they were only looking at
  const { data: documents, isError, refetch } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentAPI.getAll() as Promise<LibraryDocument[]>,
  });
  const book = documents?.find(document => document.id === bookId);

  return (
    <Layout>
      <Button variant="ghost" size="sm" asChild className="-ml-3 mb-4"><Link to="/bible"><ArrowLeft />Biblioteca</Link></Button>
      {isError && !documents && (
        <div className="space-y-3">
          <p>No se pudo cargar el libro.</p>
          <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
        </div>
      )}
      {!documents && !isError && <p role="status" className="text-muted-foreground">Cargando el libro…</p>}
      {documents && !book && (
        <EmptyState title="No encontramos este libro" action={<Button asChild><Link to="/bible">Ver la biblioteca</Link></Button>}>
          Puede que lo hayan borrado o que ya no lo compartan contigo.
        </EmptyState>
      )}
      {book && <BookContent key={book.id} book={book} />}
    </Layout>
  );
};

const BookContent = ({ book }: { book: LibraryDocument }) => {
  const navigate = useNavigate();
  const { open, share, remove } = useBookActions();
  const [isEditing, setIsEditing] = useState(false);
  const { data: profile } = useProfile();
  const { data: entries } = useLibrary();
  const { data: shelves = [] } = useShelves();
  const { data: groups = [] } = useGroups();
  const { bookmarks = [] } = useBookmarks();
  const { highlights = [] } = useOwnBookHighlights();

  const isLoggedIn = !!getToken();
  const title = getTitle(book);
  const entry = entries?.get(book.id);
  const percentage = book.is_bible ? 0 : entry?.percentage || 0;
  const isOwner = isLoggedIn && book.owner.id === profile?.id;
  const bookGroups = groups.filter(group => group.books.some(item => item.id === book.id));
  const bookShelves = shelves.filter(shelf => shelf.books.includes(book.id));
  const ownBookmarks = bookmarks.filter(item => item.document === book.id);
  const ownHighlights = highlights
    .filter(item => item.document_id === book.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const facts: [string, ReactNode][] = [
    ["Formato", book.is_bible ? `Biblia (${book.file_type.toUpperCase()})` : book.file_type.toUpperCase()],
    ["Tamaño", formatSize(book.file_size)],
    ["Añadido", formatDate(book.created_at)],
    ["Lo subió", isOwner ? "Tú" : book.owner.username],
    ...(entry?.last_read_at ? [["Última lectura", formatDate(entry.last_read_at)] as [string, ReactNode]] : []),
    ...(bookShelves.length > 0 ? [["Estantes", bookShelves.map(shelf => shelf.name).join(", ")] as [string, ReactNode]] : []),
  ];

  return (
    <div className="space-y-10">
      <section className="surface-ink relative isolate overflow-hidden sm:p-10">
        {/* The colours of its own cover, out of focus */}
        {book.cover_url && (
          <div aria-hidden className="absolute inset-0 -z-10">
            <img src={book.cover_url} alt="" className="h-full w-full scale-125 object-cover opacity-80 blur-3xl" />
            <div className="absolute inset-0 bg-ink/50" />
          </div>
        )}
        <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:gap-10">
          <BookCover id={book.id} title={title} author={book.author} url={book.cover_url} className="w-44 shrink-0 self-center shadow-2xl sm:w-56 [&>span:first-child]:text-2xl" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-4">
              <h1 className="min-w-0 text-balance break-words text-3xl font-medium tracking-tight lg:text-4xl">{title}</h1>
              {isOwner && (
                <div className="shrink-0 [&_button:hover]:bg-paper/10 [&_button:hover]:text-paper">
                  <BookMenu
                    title={title}
                    onEdit={() => setIsEditing(true)}
                    onShare={() => share(book)}
                    onDelete={async () => {
                      if (await remove(book)) navigate("/bible", { replace: true });
                    }}
                  />
                </div>
              )}
            </div>
            {book.author && <p className="mt-2 text-lg text-paper/70">{book.author}</p>}
            {percentage > 0 && (
              <p className="mt-6 flex items-center gap-3 text-sm text-paper/70">
                <span aria-hidden className="h-1.5 max-w-60 flex-1 overflow-hidden rounded-full bg-paper/15">
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${percentage}%` }} />
                </span>
                {percentage}% leído
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {canOpen(book) && (
                <Button variant="brand" size="lg" onClick={() => open(book)}>
                  {percentage > 0 && entry?.status !== "finished" ? "Seguir leyendo" : "Leer"}<ArrowRight />
                </Button>
              )}
              {isLoggedIn && profile && (
                // Its colour is see-through: needs the light card behind
                <div className="w-44 rounded-full bg-card text-foreground">
                  <SaveBook book={book} status={book.is_bible ? "" : entry?.status || ""} shelves={shelves} currentUserId={profile.id} />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-10">
          {book.description && (
            <Section title="Sobre el libro"><p className="max-w-prose whitespace-pre-line break-words">{book.description}</p></Section>
          )}

          {isLoggedIn && !book.is_bible && (
            <Section title="Tus subrayados" count={ownHighlights.length}>
              {ownHighlights.length === 0 ? (
                <p className="text-muted-foreground">Lo que subrayes mientras lees aparecerá aquí.</p>
              ) : (
                <ul className="space-y-3">
                  {ownHighlights.slice(0, MAX_HIGHLIGHTS).map(highlight => (
                    <li key={highlight.id}>
                      <Link
                        to={`/collaborative-reader/${book.id}?nota=${encodeURIComponent(highlight.id)}`}
                        className="surface quote line-clamp-4 block break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>{highlight.highlighted_text}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {ownHighlights.length > MAX_HIGHLIGHTS && (
                <Button variant="ghost" size="sm" asChild><Link to="/bible?vista=subrayados&de=libros">Ver todos tus subrayados<ArrowRight /></Link></Button>
              )}
            </Section>
          )}

          {ownBookmarks.length > 0 && (
            <Section title="Tus marcadores" count={ownBookmarks.length}>
              <ul className="surface divide-y divide-border p-2">
                {ownBookmarks.map(({ id, chapter_number, position, label, text }) => (
                  <li key={id}>
                    <Link
                      to={getBookmarkPath({ document: book.id, chapter_number, position })}
                      className="flex items-start gap-3 rounded-2xl p-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Bookmark aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{label}</span>
                        {text && <span className="line-clamp-2 text-sm text-muted-foreground">{text}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <aside className="space-y-4">
          <section aria-label="Detalles" className="surface">
            <h2 className="font-medium">Detalles</h2>
            <dl className="mt-4 space-y-3 text-sm">
              {facts.map(([name, value]) => (
                <div key={name} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{name}</dt>
                  <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {isLoggedIn && book.file_type === "epub" && !book.is_bible && (
            <section aria-label="Plan de lectura" className="surface space-y-3">
              <h2 className="font-medium">Plan de lectura</h2>
              <BookPlan documentId={book.id} canEdit percent={percentage} />
            </section>
          )}
          {bookGroups.length > 0 && (
            <section aria-label="Grupos que lo leen" className="surface">
              <h2 className="font-medium">Lo leen tus grupos</h2>
              <ul className="-mx-3 mt-2">
                {bookGroups.map(group => (
                  <li key={group.id}>
                    <Link to={`/groups/${group.id}`} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="min-w-0 truncate font-medium">{group.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{plural(group.members.length, "persona", "personas")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {isEditing && <EditBookDialog book={book} onClose={() => setIsEditing(false)} />}
    </div>
  );
};

const Section = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => (
  <section aria-label={title} className="space-y-4">
    <h2 className="text-xl font-medium tracking-tight">
      {title}{!!count && <span className="ml-2 text-base font-normal text-muted-foreground">{count}</span>}
    </h2>
    {children}
  </section>
);

export default BookDetail;
