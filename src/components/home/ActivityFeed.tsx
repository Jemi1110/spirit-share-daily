import { useState, type ReactNode } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { BookOpen, Check, Feather, HandHeart, Highlighter, MessageCircle, Mic, NotebookPen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PersonAvatar } from '@/components/PersonAvatar';
import { colorVar } from '@/components/reader/colors';
import { Button } from '@/components/ui/button';
import { getBiblePosition, getPassagePath } from '@/hooks/useBible';
import { type ActivityEvent, useActivity } from '@/hooks/useSocial';
import { getChapterName } from '@/utils/bibleCanon';

const FIRST_ITEMS = 6;

/** Chapters read one after another by the same person go together */
interface Item extends ActivityEvent {
  chapters?: string[];
}

const group = (events: ActivityEvent[]) => events.reduce<Item[]>((items, event) => {
  const last = items[items.length - 1];
  if (event.type === 'chapter' && last?.type === 'chapter' && last.user.id === event.user.id) {
    last.chapters!.push(event.chapter_id!);
  } else {
    items.push(event.type === 'chapter' ? { ...event, chapters: [event.chapter_id!] } : event);
  }
  return items;
}, []);

const biblePath = (event: ActivityEvent) => `${getPassagePath(event.bible_id!, event.chapter_id!)}?nota=${encodeURIComponent(event.id!)}`;
const readerPath = (event: ActivityEvent) => `/collaborative-reader/${event.document_id}?nota=${encodeURIComponent(event.id!)}`;

/** What it says, where it goes and its icon */
const describe = (item: Item): { action: ReactNode; detail?: ReactNode; to?: string; Icon: typeof Check } => {
  switch (item.type) {
    case 'devotional_day':
      return { action: 'hizo su devocional', Icon: Check };
    case 'chapter': {
      // The newest comes first
      const [latest] = item.chapters!;
      const bibleId = getBiblePosition().bibleId;
      return {
        action: item.chapters!.length === 1
          ? <>leyó <strong className="font-medium">{getChapterName(latest)}</strong></>
          : <>leyó {item.chapters!.length} capítulos, hasta <strong className="font-medium">{getChapterName(latest)}</strong></>,
        to: getPassagePath(bibleId, latest),
        Icon: BookOpen,
      };
    }
    case 'highlight':
      return {
        action: <>subrayó en <strong className="font-medium">{item.document_title}</strong></>,
        detail: (
          <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(item.color || 'yellow')} / 0.3)` }}>
            {item.text}
          </span>
        ),
        to: readerPath(item),
        Icon: Highlighter,
      };
    case 'note':
      return {
        action: <>comentó en <strong className="font-medium">{item.document_title}</strong></>,
        detail: item.text || (item.has_audio ? 'Dejó una nota de voz' : undefined),
        to: readerPath(item),
        Icon: item.has_audio && !item.text ? Mic : MessageCircle,
      };
    case 'bible_highlight':
      return {
        action: <>subrayó <strong className="font-medium">{item.reference}</strong></>,
        detail: (
          <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(item.color || 'yellow')} / 0.3)` }}>
            {item.text}
          </span>
        ),
        to: biblePath(item),
        Icon: Highlighter,
      };
    case 'bible_note':
      return {
        action: <>comentó <strong className="font-medium">{item.reference}</strong></>,
        detail: item.text || (item.has_audio ? 'Dejó una nota de voz' : undefined),
        to: biblePath(item),
        Icon: item.has_audio && !item.text ? Mic : MessageCircle,
      };
    case 'devotional':
      return { action: 'escribió un devocional', detail: item.text, to: `/devotionals/${item.id}`, Icon: NotebookPen };
    case 'blog':
      return { action: 'escribió un artículo', detail: item.text, to: `/blog/${item.id}`, Icon: Feather };
    case 'prayer':
      return { action: 'pidió oración', detail: item.text, to: '/community?ver=oracion', Icon: HandHeart };
  }
};

/** What friends and the people of the user's groups did in the last two weeks */
export const ActivityFeed = () => {
  const { data: events } = useActivity();
  const [showAll, setShowAll] = useState(false);
  if (!events) return null;

  const items = group(events);
  const shown = showAll ? items : items.slice(0, FIRST_ITEMS);

  return (
    <section aria-labelledby="activity-title" className="space-y-5">
      <div>
        <h2 id="activity-title" className="text-xl font-medium tracking-tight">Tu gente</h2>
        <p className="text-sm text-muted-foreground">Lo que leen y escriben tus amigos y tus grupos.</p>
      </div>

      {items.length === 0 ? (
        <div className="surface flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">Cuando tus amigos y tus grupos lean, subrayen o escriban, lo verás aquí.</p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" asChild><Link to="/friends">Añadir amigos</Link></Button>
            <Button variant="outline" asChild><Link to="/groups">Ver grupos</Link></Button>
          </div>
        </div>
      ) : (
        <div className="surface p-2 sm:p-3">
          <ul className="divide-y divide-border">
            {shown.map(item => {
              const { action, detail, to, Icon } = describe(item);
              const body = (
                <>
                  <span className="relative">
                    <PersonAvatar name={item.user.username} url={item.user.avatar} className="h-10 w-10" />
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-card ring-2 ring-card">
                      <Icon aria-hidden className="h-3.5 w-3.5" />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">
                      <strong className="font-medium">{item.user.username}</strong> {action}
                      <span className="text-muted-foreground">, {formatDistanceToNow(new Date(item.created_at), { addSuffix: true, locale: es })}</span>
                    </span>
                    {detail && <span className="quote mt-1.5 line-clamp-2 block text-base">{detail}</span>}
                  </span>
                </>
              );
              const key = `${item.type}-${item.user.id}-${item.created_at}`;
              return (
                <li key={key}>
                  {to ? (
                    <Link to={to} className="flex gap-3 rounded-2xl p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-3 p-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {items.length > FIRST_ITEMS && (
            <Button variant="ghost" className="mt-1 w-full" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Ver menos' : `Ver ${items.length - FIRST_ITEMS} más`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
