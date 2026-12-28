import { useId, useState } from 'react';
import { BookOpen, CalendarPlus, ChevronDown, Lock, MapPin, Pencil, Trash2, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MeetingDialog } from '@/components/groups/MeetingForm';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { getBiblePosition, getPassagePath } from '@/hooks/useBible';
import type { Group } from '@/hooks/useGroups';
import { formatMeetingDate, isUpcoming, useMeetingMutations, useMeetings, type Meeting, type MeetingQuestion } from '@/hooks/useMeetings';
import { useScrollToHash } from '@/hooks/useScrollToHash';
import { findChapterId } from '@/utils/bibleCanon';

interface MeetingProps {
  group: Group;
  currentUserId: number | undefined;
}

/** When the group meets next, what to read before and what each one thinks */
export const Meetings = ({ group, currentUserId }: MeetingProps) => {
  const { data: meetings, isError, refetch } = useMeetings(group.id);
  const [editing, setEditing] = useState<Meeting | 'new' | null>(null);
  const section = useScrollToHash<HTMLElement>('#reunion', !!meetings);
  const isLeader = currentUserId === group.owner.id;

  if (isError && !meetings) {
    return (
      <section className="surface space-y-3">
        <p>No se pudieron cargar las reuniones.</p>
        <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
      </section>
    );
  }
  if (!meetings || (meetings.length === 0 && !isLeader)) return null;

  const [next, ...later] = meetings.filter(isUpcoming);
  const past = meetings.filter(meeting => !isUpcoming(meeting)).reverse();
  const others = [...later, ...past];

  return (
    <section ref={section} aria-labelledby="meetings-title" className="scroll-mt-24 space-y-4">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 id="meetings-title" className="text-xl font-medium tracking-tight">Próxima reunión</h2>
        {isLeader && <Button variant="outline" size="sm" onClick={() => setEditing('new')}><CalendarPlus />Programar</Button>}
      </div>
      {next
        ? <div className="surface"><MeetingContent key={next.id} meeting={next} group={group} currentUserId={currentUserId} onEdit={() => setEditing(next)} /></div>
        : (
          <p className="text-muted-foreground">
            {isLeader ? 'Pon el día, qué leer antes y unas preguntas. El grupo recibirá un aviso.' : 'Todavía no hay fecha para la siguiente.'}
          </p>
        )}
      {others.map(meeting => (
        <details key={meeting.id} className="surface group p-0">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block text-sm font-medium first-letter:uppercase">{formatMeetingDate(meeting.starts_at)}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {[isUpcoming(meeting) ? 'Más adelante' : 'Ya pasó', meeting.reading].filter(Boolean).join(', ')}
              </span>
            </span>
            <ChevronDown aria-hidden className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-6 pb-6">
            <MeetingContent meeting={meeting} group={group} currentUserId={currentUserId} onEdit={() => setEditing(meeting)} />
          </div>
        </details>
      ))}
      {editing && (
        <MeetingDialog
          group={group}
          meeting={editing === 'new' ? undefined : editing}
          previous={meetings[meetings.length - 1]}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
};

const getLink = (place: string) => (/^https?:\/\/\S+$/i.test(place) ? place : null);

const MeetingContent = ({ meeting, group, currentUserId, onEdit }: MeetingProps & { meeting: Meeting; onEdit: () => void }) => {
  const { remove } = useMeetingMutations();
  const isLeader = currentUserId === group.owner.id;
  const link = getLink(meeting.place);
  const chapterId = findChapterId(meeting.reading);
  const book = group.books.find(item => item.name === meeting.reading);
  const readingPath = chapterId
    ? getPassagePath(getBiblePosition().bibleId, chapterId)
    : book && `/collaborative-reader/${book.id}?grupo=${group.id}`;
  const answered = new Set(meeting.questions.flatMap(question => question.answers.map(answer => answer.user.id)));
  const linkClass = 'rounded font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <h3 className="text-balance text-2xl font-medium tracking-tight first-letter:uppercase">{formatMeetingDate(meeting.starts_at)}</h3>
        {isLeader && (
          <div className="-mr-2 -mt-1 flex shrink-0">
            <Button variant="ghost" size="icon" aria-label="Cambiar la reunión" title="Cambiar" onClick={onEdit}><Pencil /></Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Eliminar la reunión"
              title="Eliminar"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm('¿Eliminar esta reunión? También se borrarán las respuestas. No se puede deshacer.')) remove.mutate(meeting.id);
              }}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </div>
      <ul className="mt-4 space-y-2 empty:hidden">
        {meeting.place && (
          <li className="flex items-start gap-3">
            {link ? <Video aria-hidden className="mt-1 h-4 w-4 shrink-0" /> : <MapPin aria-hidden className="mt-1 h-4 w-4 shrink-0" />}
            <span className="min-w-0 break-words">
              {link ? <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>Entrar a la videollamada</a> : meeting.place}
            </span>
          </li>
        )}
        {meeting.reading && (
          <li className="flex items-start gap-3">
            <BookOpen aria-hidden className="mt-1 h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">Para leer antes: {readingPath ? <Link to={readingPath} className={linkClass}>{meeting.reading}</Link> : meeting.reading}</span>
          </li>
        )}
      </ul>
      {meeting.questions.length > 0 && (
        <div className="mt-6 border-t border-border pt-5">
          <p className="text-sm text-muted-foreground">
            {isLeader
              ? `Han respondido ${answered.size} de ${group.members.length} personas.`
              : `Responde antes de llegar. Si no la compartes, solo la verá ${group.owner.username}, que dirige el grupo.`}
          </p>
          <ol className="mt-4 space-y-6">
            {meeting.questions.map(question => (
              <li key={question.id}><Question question={question} meetingId={meeting.id} currentUserId={currentUserId} isLeader={isLeader} /></li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
};

interface QuestionProps {
  question: MeetingQuestion;
  meetingId: string;
  currentUserId: number | undefined;
  isLeader: boolean;
}

const Question = ({ question, meetingId, currentUserId, isLeader }: QuestionProps) => {
  const id = useId();
  const { answer } = useMeetingMutations();
  const own = question.answers.find(item => item.user.id === currentUserId);
  const others = question.answers.filter(item => item !== own);
  const [text, setText] = useState(own?.text || '');
  const [isShared, setIsShared] = useState(own?.is_shared || false);
  const hasChanged = text.trim() !== (own?.text || '') || (!!own && isShared !== own.is_shared);

  return (
    <div className="space-y-3">
      <label htmlFor={`${id}-text`} className="block break-words font-medium">{question.text}</label>
      {others.length > 0 && (
        <ul className="space-y-3">
          {others.map(item => (
            <li key={item.user.id} className="flex gap-3">
              <PersonAvatar name={item.user.username} url={item.user.avatar} />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 text-sm">
                  <span className="font-medium">{item.user.username}</span>
                  {!item.is_shared && <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock aria-hidden className="h-3 w-3" />Solo para ti</span>}
                </p>
                <p className="whitespace-pre-wrap break-words">{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={event => {
          event.preventDefault();
          answer.mutate({ id: meetingId, question: question.id, text: text.trim(), is_shared: isShared });
        }}
        className="space-y-2"
      >
        <Textarea id={`${id}-text`} placeholder="Tu respuesta" value={text} onChange={event => setText(event.target.value)} maxLength={2000} rows={2} />
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm">
            <Switch id={`${id}-shared`} checked={isShared} onCheckedChange={setIsShared} />
            <label htmlFor={`${id}-shared`}>Compartir con el grupo</label>
          </span>
          {hasChanged
            ? <Button type="submit" size="sm" disabled={answer.isPending}>{text.trim() ? 'Guardar respuesta' : 'Borrar respuesta'}</Button>
            : own && <span className="text-sm text-muted-foreground">{own.is_shared ? 'La ve el grupo' : isLeader ? 'Solo la ves tú' : 'Guardada'}</span>}
        </div>
      </form>
    </div>
  );
};
