import { differenceInCalendarDays } from 'date-fns';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMeetingDate, isUpcoming, useMeetings } from '@/hooks/useMeetings';

const DAYS_BEFORE = 7;

const getWhen = (date: string) => {
  const days = differenceInCalendarDays(new Date(date), new Date());
  if (days <= 0) return 'Hoy';
  return days === 1 ? 'Mañana' : `En ${days} días`;
};

/** The first meeting of the week, of any group. Nothing when there are none */
export const NextMeeting = () => {
  const { data: meetings } = useMeetings();
  const meeting = meetings?.find(isUpcoming);
  if (!meeting || differenceInCalendarDays(new Date(meeting.starts_at), new Date()) > DAYS_BEFORE) return null;

  return (
    <Link
      to={`/groups/${meeting.group}#reunion`}
      className="surface-brand group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex items-center justify-between gap-4">
        <span className="min-w-0 truncate text-sm">Reunión de {meeting.group_name}</span>
        <ArrowRight aria-hidden className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
      </span>
      <span className="mt-1 block text-2xl font-medium tracking-tight">{getWhen(meeting.starts_at)}</span>
      <span className="mt-1 block text-sm first-letter:uppercase">{formatMeetingDate(meeting.starts_at)}</span>
      {meeting.reading && <span className="mt-3 block break-words text-sm font-medium">Para leer: {meeting.reading}</span>}
    </Link>
  );
};
