import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { BIBLE_SECTIONS, getCanonBook } from '@/utils/bibleCanon';
import { toDateString } from '@/utils/readingPlan';

export interface BiblePlan {
  id: number;
  group: string;
  group_name: string;
  /** Their ids, in the order they're read */
  books: string[];
  start_date: string;
  end_date: string;
  /** The chapters the current user has read for this plan */
  read: string[];
  /** How many each member has read. Those who haven't begun aren't here */
  progress: { user: number; count: number }[];
}

export const BIBLE_PLANS_KEY = ['bible-plans'];

const getBooks = (testament?: 'old' | 'new') =>
  BIBLE_SECTIONS.filter(section => !testament || section.testament === testament).flatMap(section => section.books.map(book => book.id));

/** The usual plans. Any other is one book */
export const PLAN_IDEAS = [
  { name: 'Los cuatro evangelios', books: ['MAT', 'MRK', 'LUK', 'JHN'], days: 30 },
  { name: 'Proverbios', books: ['PRO'], days: 31 },
  { name: 'Salmos', books: ['PSA'], days: 50 },
  { name: 'Nuevo Testamento', books: getBooks('new'), days: 90 },
  { name: 'Toda la Biblia', books: getBooks(), days: 365 },
];

export const getPlanName = (books: string[]) =>
  PLAN_IDEAS.find(idea => idea.books.join() === books.join())?.name
  || books.map(id => getCanonBook(id)?.name || id).join(', ');

export const getChapters = (books: string[]) =>
  books.flatMap(id => Array.from({ length: getCanonBook(id)?.chapters || 0 }, (_, index) => `${id}.${index + 1}`));

/** The last day of a plan that lasts those days */
export const getEndDate = (start: string, days: number) => toDateString(addDays(parseISO(start), days - 1));

/** "Mateo 27-28, Marcos 1" */
export const formatChapters = (chapterIds: string[]) => {
  const ranges: { book: string; first: number; last: number }[] = [];
  chapterIds.forEach(id => {
    const [book, number] = [id.split('.')[0], Number(id.split('.')[1])];
    const range = ranges[ranges.length - 1];
    if (range?.book === book && range.last === number - 1) range.last = number;
    else ranges.push({ book, first: number, last: number });
  });
  return ranges
    .map(({ book, first, last }) => `${getCanonBook(book)?.name || book} ${first === last ? first : `${first}-${last}`}`)
    .join(', ');
};

/** What the plan asks for today, dividing the chapters evenly between its days */
export const getPlanDay = (plan: BiblePlan) => {
  const chapters = getChapters(plan.books);
  const totalDays = differenceInCalendarDays(parseISO(plan.end_date), parseISO(plan.start_date)) + 1;
  const day = differenceInCalendarDays(new Date(), parseISO(plan.start_date)) + 1;
  const countBy = (days: number) => Math.floor((chapters.length * Math.min(totalDays, Math.max(0, days))) / totalDays);
  const dueBefore = countBy(day - 1);
  const dueToday = countBy(day);
  const read = new Set(plan.read);
  return {
    /** 0 or less before it begins */
    day,
    totalDays,
    total: chapters.length,
    /** How many had to be read by yesterday, and by the end of today */
    dueBefore,
    dueToday,
    today: chapters.slice(dueBefore, dueToday),
    /** Those of the days before that the user still has to read */
    pending: chapters.slice(0, dueBefore).filter(id => !read.has(id)),
  };
};
