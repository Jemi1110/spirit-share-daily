import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, UserPlus } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import { BookCover } from "@/components/BookCover";
import Layout from "@/components/Layout";
import { PersonAvatar } from "@/components/PersonAvatar";
import { SharedEntries } from "@/components/SharedEntries";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/useProfile";
import { useFriendActions, useFriends, type Person } from "@/hooks/useSocial";
import { cn } from "@/lib/utils";
import { ApiError, userAPI } from "@/services/api";
import { getToday } from "@/utils/readingPlan";

interface PublicProfile extends Person {
  bio: string;
}

interface FriendReading {
  streak: number;
  books: {
    /** Null when the user can't open it */
    id: string | null;
    name: string;
    author: string;
    cover_url: string | null;
    status: "reading" | "finished";
    percentage: number;
  }[];
}

const BOOK_SECTIONS = [
  { status: "reading", title: "Está leyendo" },
  { status: "finished", title: "Ha terminado" },
] as const;

/** Someone else's profile. Their streak and books are only for their friends */
const PersonProfile = () => {
  const { userId = "" } = useParams();
  const { data: ownProfile } = useProfile();
  const { data: person, error, refetch } = useQuery({
    queryKey: ["person", userId],
    queryFn: () => userAPI.getById(userId) as Promise<PublicProfile>,
    retry: (failures, reason) => !(reason instanceof ApiError) && failures < 2,
  });

  if (ownProfile && String(ownProfile.id) === userId) return <Navigate to="/profile" replace />;

  const isMissing = error instanceof ApiError && error.status === 404;
  return (
    <Layout>
      <div className="space-y-6">
        <Button variant="ghost" size="sm" asChild className="-ml-3"><Link to="/friends"><ArrowLeft />Amigos</Link></Button>
        {error && (
          <div className="space-y-3">
            <p>{isMissing ? "No encontramos a esta persona." : "No se pudo cargar este perfil."}</p>
            {!isMissing && <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>}
          </div>
        )}
        {!person && !error && <p role="status" className="text-muted-foreground">Cargando el perfil…</p>}
        {person && <PersonContent key={person.id} person={person} />}
      </div>
    </Layout>
  );
};

const PersonContent = ({ person }: { person: PublicProfile }) => {
  const { data: friends } = useFriends();
  const isFriend = !!friends?.friends.some(item => item.user.id === person.id);
  const today = getToday();
  const { data, isError } = useQuery({
    queryKey: ["person", String(person.id), "reading", today],
    queryFn: () => userAPI.getReading(person.id, today) as Promise<FriendReading>,
    enabled: isFriend,
  });
  const reading = isFriend ? data : undefined; // What was loaded stays in memory after the friendship ends

  return (
    <div className="space-y-10">
      <section className={cn("grid gap-4", reading && "md:grid-cols-[2fr_1fr]")}>
        <div className="surface flex flex-col gap-6 sm:flex-row sm:items-center sm:p-8">
          <PersonAvatar name={person.username} url={person.avatar} className="h-24 w-24 bg-ink text-3xl text-brand dark:bg-muted" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-3xl font-medium tracking-tight">{person.username}</h1>
            {person.bio && <p className="mt-3 max-w-prose whitespace-pre-wrap break-words">{person.bio}</p>}
            {friends && <div className="mt-5"><FriendButton person={person} /></div>}
          </div>
        </div>
        {reading && (
          <div className={cn("flex flex-col justify-between gap-6", reading.streak > 0 ? "surface-brand" : "surface")}>
            <h2 className="font-medium">Su racha de lectura</h2>
            <p>
              <span className="block font-dots text-7xl leading-none">{reading.streak}</span>
              <span className="mt-2 block text-sm">{reading.streak === 1 ? "día cumplido" : "días seguidos"}</span>
            </p>
          </div>
        )}
      </section>

      {friends && !isFriend && (
        <p className="text-muted-foreground">Cuando sean amigos, verás aquí su racha y los libros que lee.</p>
      )}
      {isError && <p>No se pudieron cargar su racha y sus libros.</p>}
      {reading && BOOK_SECTIONS.map(({ status, title }) => {
        const books = reading.books.filter(book => book.status === status);
        if (books.length === 0) return null;
        return (
          <section key={status} className="space-y-5">
            <h2 className="text-xl font-medium tracking-tight">{title}</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
              {books.map((book, index) => <li key={book.id || `${book.name}-${index}`}><FriendBook book={book} /></li>)}
            </ul>
          </section>
        );
      })}

      <SharedEntries userId={person.id} />
    </div>
  );
};

const FriendBook = ({ book }: { book: FriendReading["books"][number] }) => {
  const title = book.name.replace(/\.epub$/i, "");
  const content = (
    <>
      <BookCover id={book.id || book.name} title={title} url={book.cover_url} />
      <span className="mt-3 line-clamp-2 block break-words font-medium">{title}</span>
      {book.author && <span className="block truncate text-sm text-muted-foreground">{book.author}</span>}
      {book.status === "reading" && <span className="block text-sm text-muted-foreground">{book.percentage}%</span>}
    </>
  );
  if (!book.id) return content;
  return (
    <Link
      to={`/collaborative-reader/${book.id}`}
      className="block rounded-xl underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      {content}
    </Link>
  );
};

/** What the user can do about being friends with them */
const FriendButton = ({ person }: { person: Person }) => {
  const { data } = useFriends();
  const { add, accept } = useFriendActions();
  const isThem = (item: { user: Person }) => item.user.id === person.id;
  const received = data?.received.find(isThem);

  if (data?.friends.some(isThem)) {
    return <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Check aria-hidden className="h-4 w-4" />Son amigos</p>;
  }
  if (received) {
    return <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(received.id)}><Check />Aceptar solicitud</Button>;
  }
  if (data?.sent.some(isThem)) return <p className="text-sm text-muted-foreground">Solicitud enviada</p>;
  return <Button size="sm" disabled={add.isPending} onClick={() => add.mutate(person.username)}><UserPlus />Añadir como amigo</Button>;
};

export default PersonProfile;
