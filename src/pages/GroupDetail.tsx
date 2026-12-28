import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowLeft, BookOpen, Copy, Plus, RefreshCw, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BookCover } from '@/components/BookCover';
import { BookPlan } from '@/components/BookPlan';
import { Prayers } from '@/components/community/Prayers';
import { GroupBiblePlan } from '@/components/groups/GroupBiblePlan';
import { Meetings } from '@/components/groups/Meetings';
import Layout from '@/components/Layout';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { PrayerDialog } from '@/components/PrayerForm';
import { colorVar } from '@/components/reader/colors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BookDocument } from '@/hooks/useBook';
import { useBiblePlans } from '@/hooks/useBiblePlans';
import { useGroup, useGroupActivity, useGroupMutation, type Group, type GroupActivity } from '@/hooks/useGroups';
import { useMeetings } from '@/hooks/useMeetings';
import { useProfile } from '@/hooks/useProfile';
import { useScrollToHash } from '@/hooks/useScrollToHash';
import { ApiError, documentAPI, groupAPI } from '@/services/api';

// Beyond this, the list of readers of a book says more than the book itself
const MAX_READERS = 5;

interface SectionProps {
  group: Group;
  activity: GroupActivity | undefined;
  currentUserId: number | undefined;
}

const GroupDetail = () => {
  const { groupId = '' } = useParams();
  const { data: group, error, refetch } = useGroup(groupId);
  const { data: activity } = useGroupActivity(groupId);
  const { data: profile } = useProfile();

  if (!group) {
    const isMissing = error instanceof ApiError && error.status === 404;
    return (
      <Layout>
        {!error && <p role="status" className="text-muted-foreground">Cargando el grupo…</p>}
        {error && (
          <div className="space-y-4">
            <p>{isMissing ? 'Este grupo no existe o ya no formas parte de él.' : 'No se pudo cargar el grupo.'}</p>
            {isMissing
              ? <Button variant="outline" asChild><Link to="/groups">Ver mis grupos</Link></Button>
              : <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>}
          </div>
        )}
      </Layout>
    );
  }

  const section = { group, activity, currentUserId: profile?.id };
  return (
    <Layout>
      <div>
        <Link to="/groups" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Grupos
        </Link>
        <h1 className="mt-4 text-balance break-words text-3xl font-medium tracking-tight lg:text-4xl">{group.name}</h1>
        {group.description && <p className="mt-2 max-w-prose text-muted-foreground">{group.description}</p>}

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-10">
            <Meetings group={group} currentUserId={profile?.id} />
            <GroupBiblePlan group={group} currentUserId={profile?.id} />
            <Books {...section} />
            <GroupPrayers group={group} />
            <Activity {...section} />
          </div>
          <div className="min-w-0 space-y-4">
            <Members {...section} />
            <Invitation {...section} />
            <LeaveGroup {...section} />
          </div>
        </div>
      </div>
    </Layout>
  );
};

/** What its members asked for, only here */
const GroupPrayers = ({ group }: Pick<SectionProps, 'group'>) => {
  const [isAsking, setIsAsking] = useState(false);
  // They go above
  const { isFetched: hasMeetings } = useMeetings(group.id);
  const { isFetched: hasPlans } = useBiblePlans();
  const section = useScrollToHash<HTMLDivElement>('#oracion', hasMeetings && hasPlans);
  return (
    <div ref={section} className="scroll-mt-24">
      <Prayers groupId={group.id} onAsk={() => setIsAsking(true)} />
      {isAsking && (
        <PrayerDialog audience={{ visibility: 'group', group: group.id, group_name: group.name }} onClose={() => setIsAsking(false)} />
      )}
    </div>
  );
};

const Books = ({ group, activity, currentUserId }: SectionProps) => {
  const [isAdding, setIsAdding] = useState(false);
  const removeBook = useGroupMutation(
    (documentId: string) => groupAPI.removeBook(group.id, documentId),
    'No se pudo quitar el libro'
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-medium tracking-tight">Libros</h2>
        {!isAdding && (
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            <Plus />
            Añadir libro
          </Button>
        )}
      </div>

      {isAdding && <AddBook group={group} currentUserId={currentUserId} onClose={() => setIsAdding(false)} />}
      {group.books.length === 0 && !isAdding && (
        <p className="text-muted-foreground">Añade un libro de tu biblioteca para empezar a leer juntos.</p>
      )}

      <ul className="space-y-4">
        {group.books.map(book => {
          const progressOf = (userId: number) =>
            activity?.progress.find(({ user, document }) => user === userId && document === book.id)?.percentage;
          const readers = group.members
            .filter(member => progressOf(member.id) !== undefined)
            .sort((a, b) => progressOf(b.id)! - progressOf(a.id)!);
          const canRemove = currentUserId === group.owner.id || currentUserId === book.owner.id;

          return (
            <li key={book.id} className="surface flex items-start gap-6">
              <BookCover id={book.id} title={book.name} url={book.cover_url} className="hidden w-28 shrink-0 sm:flex" />
              <div className="min-w-0 flex-1 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-medium">{book.name}</h3>
                    <p className="text-sm text-muted-foreground">Lo compartió {book.owner.username}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" asChild>
                      <Link to={`/collaborative-reader/${book.id}?grupo=${group.id}`}>
                        <BookOpen />
                        Leer
                      </Link>
                    </Button>
                    {canRemove && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        aria-label={`Quitar ${book.name} del grupo`}
                        title="Quitar del grupo"
                        onClick={() => {
                          if (window.confirm(`¿Quitar «${book.name}» del grupo? Los demás dejarán de poder leerlo aquí.`)) {
                            removeBook.mutate(book.id);
                          }
                        }}
                      >
                        <X />
                      </Button>
                    )}
                  </div>
                </div>
                <BookPlan
                  documentId={book.id}
                  groupId={group.id}
                  canEdit={currentUserId === group.owner.id}
                />
                {readers.length > 0 && (
                  <ul className="space-y-2 text-sm">
                    {readers.slice(0, MAX_READERS).map(reader => {
                      const percentage = Math.round(progressOf(reader.id)!);
                      return (
                        <li key={reader.id} className="flex items-center gap-3">
                          <span className="w-24 shrink-0 truncate">{reader.id === currentUserId ? 'Tú' : reader.username}</span>
                          <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <span className="block h-full rounded-full bg-foreground dark:bg-brand" style={{ width: `${percentage}%` }} />
                          </span>
                          <span className="w-10 text-right tabular-nums text-muted-foreground">{percentage}%</span>
                        </li>
                      );
                    })}
                    {readers.length > MAX_READERS && (
                      <li className="text-muted-foreground">y {readers.length - MAX_READERS} más</li>
                    )}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

interface AddBookProps {
  group: Group;
  currentUserId: number | undefined;
  onClose: () => void;
}

const AddBook = ({ group, currentUserId, onClose }: AddBookProps) => {
  const { data: documents, isError } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documentAPI.getAll() as Promise<(BookDocument & { is_public: boolean })[]>,
  });
  const addBook = useGroupMutation(
    (documentId: string) => groupAPI.addBook(group.id, documentId),
    'No se pudo añadir el libro'
  );
  const available = documents?.filter(document => (
    document.file_type === 'epub'
    && (document.owner.id === currentUserId || document.is_public)
    && !group.books.some(book => book.id === document.id)
  ));

  return (
    <div className="surface space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Elige un libro de tu biblioteca</h3>
        <Button variant="ghost" size="icon" className="-mr-2 h-9 w-9" aria-label="Cerrar" onClick={onClose}><X /></Button>
      </div>
      <p className="text-sm text-muted-foreground">Todos los miembros podrán leerlo. Comparte solo libros que tengas derecho a compartir.</p>
      {isError && <p>No se pudo cargar tu biblioteca.</p>}
      {!documents && !isError && <p role="status" className="text-muted-foreground">Cargando tu biblioteca…</p>}
      {available?.length === 0 && (
        <p className="text-sm">
          No tienes más libros EPUB para añadir. <Link to="/bible" className="underline underline-offset-4">Sube uno a tu biblioteca</Link>.
        </p>
      )}
      <ul>
        {available?.map(document => (
          <li key={document.id}>
            <button
              type="button"
              disabled={addBook.isPending}
              onClick={() => addBook.mutate(document.id, { onSuccess: onClose })}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 break-words">{document.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

const Activity = ({ group, activity }: SectionProps) => {
  const bookName = (id: string) => group.books.find(book => book.id === id)?.name;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-medium tracking-tight">Actividad</h2>
      {activity?.highlights.length === 0 && (
        <p className="text-muted-foreground">Aquí aparecerán los subrayados y notas que compartan al leer.</p>
      )}
      <ul className="space-y-4">
        {activity?.highlights.map(highlight => (
          <li key={highlight.id} className="surface">
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{highlight.user_name}</span> en {bookName(highlight.document_id)},{' '}
              {formatDistanceToNow(new Date(highlight.created_at), { addSuffix: true, locale: es })}
            </p>
            <Link
              to={`/collaborative-reader/${highlight.document_id}?grupo=${group.id}&nota=${encodeURIComponent(highlight.id)}`}
              className="quote mt-3 line-clamp-5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>
                {highlight.highlighted_text}
              </span>
            </Link>
            {highlight.comments.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                {highlight.comments.map(comment => (
                  <li key={comment.id} className="break-words">
                    <span className="font-semibold">{comment.user_name}</span> {comment.text}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

const Members = ({ group, activity, currentUserId }: SectionProps) => {
  const removeMember = useGroupMutation(
    (userId: number) => groupAPI.removeMember(group.id, userId),
    'No se pudo quitar a esta persona'
  );

  return (
    <section className="surface space-y-4">
      <h2 className="font-medium">Miembros ({group.members.length})</h2>
      <ul className="space-y-3">
        {group.members.map(member => {
          const count = activity?.highlight_counts[member.id] || 0;
          return (
            <li key={member.id} className="flex min-h-9 items-center gap-3">
              <PersonAvatar name={member.username} url={member.avatar} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium"><PersonLink person={member} />{member.id === currentUserId && ' (tú)'}</span>
                <span className="block text-xs text-muted-foreground">
                  {member.id === group.owner.id && 'Responsable, '}
                  {count === 0 ? 'sin subrayados' : `${count} ${count === 1 ? 'subrayado' : 'subrayados'}`}
                </span>
              </span>
              {currentUserId === group.owner.id && member.id !== group.owner.id && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={`Quitar a ${member.username} del grupo`}
                  title="Quitar del grupo"
                  onClick={() => {
                    if (window.confirm(`¿Quitar a ${member.username}? También se quitarán sus libros, y el enlace de invitación cambiará.`)) {
                      removeMember.mutate(member.id);
                    }
                  }}
                >
                  <X />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const Invitation = ({ group, currentUserId }: SectionProps) => {
  const link = `${window.location.origin}/groups/invite/${group.invite_code}`;
  const resetInvite = useGroupMutation(() => groupAPI.resetInvite(group.id), 'No se pudo cambiar el enlace');

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  };

  return (
    <section className="surface space-y-3">
      <h2 className="font-medium">Invitar</h2>
      <p className="text-sm text-muted-foreground">Cualquiera con este enlace y una cuenta puede unirse.</p>
      <div className="flex gap-2">
        <Input readOnly aria-label="Enlace de invitación" value={link} onFocus={event => event.target.select()} />
        <Button onClick={copyLink}><Copy />Copiar</Button>
      </div>
      {currentUserId === group.owner.id && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3"
          disabled={resetInvite.isPending}
          onClick={() => {
            if (!window.confirm('El enlace actual dejará de funcionar. ¿Crear uno nuevo?')) return;
            resetInvite.mutate(undefined, { onSuccess: () => toast.success('Enlace nuevo creado') });
          }}
        >
          <RefreshCw />
          Cambiar el enlace
        </Button>
      )}
    </section>
  );
};

const LeaveGroup = ({ group, currentUserId }: SectionProps) => {
  const navigate = useNavigate();
  const isOwner = currentUserId === group.owner.id;
  const leave = useGroupMutation(
    () => (isOwner ? groupAPI.delete(group.id) : groupAPI.leave(group.id)),
    isOwner ? 'No se pudo eliminar el grupo' : 'No se pudo salir del grupo'
  );
  if (currentUserId === undefined) return null;

  const question = isOwner
    ? `¿Eliminar «${group.name}» para todos? Las notas del grupo solo las podrá ver quien las escribió. No se puede deshacer.`
    : `¿Salir de «${group.name}»? Dejarás de ver sus libros y notas, y tus libros saldrán contigo.`;

  return (
    <Button
      variant="ghost"
      size="sm"
      className="ml-3 text-destructive hover:text-destructive"
      disabled={leave.isPending}
      onClick={() => {
        if (window.confirm(question)) leave.mutate(undefined, { onSuccess: () => navigate('/groups') });
      }}
    >
      {isOwner ? 'Eliminar el grupo' : 'Salir del grupo'}
    </Button>
  );
};

export default GroupDetail;
