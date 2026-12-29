import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getPassagePath } from '@/hooks/useBible';
import { formatMeetingDate } from '@/hooks/useMeetings';
import { cn } from '@/lib/utils';
import { getToken, notificationAPI } from '@/services/api';

interface Notification {
  type: 'friend_request' | 'nudge' | 'note' | 'bible_note' | 'comment' | 'prayer_answered' | 'meeting' | 'meeting_soon';
  user: { id: number; username: string; avatar?: string | null };
  created_at: string;
  id?: string;
  /** Of the meeting, or where the prayer was asked, if it was in a group */
  group_id?: string | null;
  group_name?: string;
  starts_at?: string;
  document_id?: string;
  document_title?: string;
  bible_id?: string;
  chapter_id?: string;
  reference?: string;
  text?: string;
  has_audio?: boolean;
  /** Of a comment: where it is. Of a reminder: what for */
  kind?: 'devotionals' | 'blog' | 'devotional' | 'reading';
  /** Of a comment: whether the text is the user's */
  is_author?: boolean;
}

const SEEN_KEY = 'notifications-seen-at';
const REFRESH_INTERVAL_MS = 60_000;

const describe = (item: Notification): { text: string; to: string } => {
  const note = item.text ? `: «${item.text}»` : item.has_audio ? ' con una nota de voz' : '';
  switch (item.type) {
    case 'friend_request':
      return { text: 'quiere ser tu amigo', to: '/friends' };
    case 'nudge':
      return { text: item.kind === 'reading' ? 'te recuerda leer hoy' : 'te recuerda hacer tu devocional', to: '/feed' };
    case 'note':
      return {
        text: `comentó tu subrayado en ${item.document_title}${note}`,
        to: `/collaborative-reader/${item.document_id}?nota=${encodeURIComponent(item.id!)}`,
      };
    case 'comment':
      return {
        text: `${item.is_author ? 'comentó tu texto' : 'también comentó en'} «${item.document_title}»${note}`,
        to: `/${item.kind}/${item.id}#comentarios`,
      };
    case 'meeting':
    case 'meeting_soon':
      return {
        text: `${item.type === 'meeting' ? 'convoca la reunión' : 'te espera en la reunión'} de ${item.group_name}: ${formatMeetingDate(item.starts_at!)}`,
        to: `/groups/${item.group_id}#reunion`,
      };
    case 'prayer_answered':
      return {
        text: `da gracias: su petición «${item.text}», por la que oraste, fue respondida`,
        to: item.group_id ? `/groups/${item.group_id}?respondidas#oracion` : '/community?ver=oracion&respondidas',
      };
    case 'bible_note':
      return {
        text: `comentó tu subrayado de ${item.reference}${note}`,
        to: `${getPassagePath(item.bible_id!, item.chapter_id!)}?nota=${encodeURIComponent(item.id!)}`,
      };
  }
};

/** Tells the user what others did for them. While the app is in the background, the browser can say it too */
export const NotificationsBell = () => {
  const [seenAt, setSeenAt] = useState(() => localStorage.getItem(SEEN_KEY) || '');
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  const announced = useRef<string | null>(null);
  const { data: items = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationAPI.getAll() as Promise<Notification[]>,
    enabled: !!getToken(),
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: true,
  });
  const unread = items.filter(item => item.created_at > seenAt);
  const newest = items[0]?.created_at;

  // A notice from the browser for what arrives while the user is elsewhere
  useEffect(() => {
    if (!newest) return;
    const previous = announced.current;
    announced.current = newest;
    if (previous === null || permission !== 'granted' || !document.hidden) return;
    const arrived = items.filter(item => item.created_at > previous);
    if (arrived.length === 0) return;
    const { text } = describe(arrived[0]);
    const notice = new Notification(
      arrived.length === 1 ? `${arrived[0].user.username} ${text}` : `${arrived.length} avisos nuevos en Strahan`,
      { tag: 'strahan', icon: '/icon-192.png' }
    );
    notice.onclick = () => window.focus();
  }, [newest, items, permission]);

  if (!getToken()) return null;

  const markSeen = () => {
    if (!newest || newest <= seenAt) return;
    localStorage.setItem(SEEN_KEY, newest);
    setSeenAt(newest);
  };

  return (
    <Popover onOpenChange={isOpen => !isOpen && markSeen()}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-10 w-10 rounded-full"
          aria-label={unread.length > 0 ? `Avisos, ${unread.length} sin ver` : 'Avisos'}
        >
          <Bell />
          {unread.length > 0 && (
            <span aria-hidden className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-ink">
              {unread.length > 9 ? '9+' : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[min(22rem,calc(100vw-2rem))] rounded-2xl p-2">
        <p className="px-3 pb-2 pt-1 font-medium">Avisos</p>
        {items.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-muted-foreground">
            Aquí verás cuando alguien te pida ser tu amigo, te recuerde leer o hacer tu devocional, comente lo que escribes y subrayas, convoque una reunión de tu grupo o reciba respuesta a algo por lo que oraste.
          </p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {items.map(item => {
              const { text, to } = describe(item);
              const isNew = item.created_at > seenAt;
              return (
                <li key={`${item.type}-${item.user.id}-${item.created_at}`}>
                  <Link
                    to={to}
                    onClick={markSeen}
                    className={cn(
                      'flex gap-3 rounded-xl p-3 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isNew && 'bg-brand/15'
                    )}
                  >
                    <PersonAvatar name={item.user.username} url={item.user.avatar} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2"><strong className="font-medium">{item.user.username}</strong> {text}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(item.created_at), { addSuffix: true, locale: es })}
                      </span>
                    </span>
                    {isNew && <span className="sr-only">Nuevo</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {permission === 'default' && (
          <Button
            variant="outline"
            size="sm"
            className="m-2 mt-1"
            onClick={async () => setPermission(await Notification.requestPermission())}
          >
            Avisarme también en el navegador
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
};
