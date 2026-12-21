import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

export interface ReadingPlan {
  id: number;
  document: string;
  document_name: string;
  group: string | null;
  group_name: string | null;
  start_date: string;
  end_date: string;
  start_percentage: number;
  /** How much the current user has read */
  progress: number;
}

/** A date as the backend expects it, in the reader's time zone */
export const toDateString = (date: Date) => format(date, 'yyyy-MM-dd');
export const getToday = () => toDateString(new Date());

export const formatPlanDate = (date: string) => format(parseISO(date), "d 'de' MMMM", { locale: es });

/** Percentage of the book to reach by the end of today, reading the same amount every day */
export const getTodayTarget = ({ start_date, end_date, start_percentage }: ReadingPlan) => {
  const totalDays = differenceInCalendarDays(parseISO(end_date), parseISO(start_date)) + 1;
  const day = differenceInCalendarDays(new Date(), parseISO(start_date)) + 1;
  const part = Math.min(1, Math.max(0, day / totalDays));
  return Math.round(start_percentage + (100 - start_percentage) * part);
};
