import {
  BookMarked, Bookmark, BookOpen, Church, CircleCheck, Coffee, Flower2, Gift, GraduationCap, HandHeart, Heart, Moon,
  Sprout, Star, Sun, type LucideIcon,
} from 'lucide-react';
import { colorVar, type HighlightColor } from '@/components/reader/colors';
import type { BookStatus } from '@/hooks/useLibrary';

export interface Picture {
  icon: LucideIcon;
  color: HighlightColor;
  /** For people who can't see it */
  name: string;
}

export const STATUS_PICTURES: Record<BookStatus, Picture> = {
  reading: { icon: BookOpen, color: 'yellow', name: 'Leyendo' },
  want: { icon: Bookmark, color: 'blue', name: 'Por leer' },
  finished: { icon: CircleCheck, color: 'green', name: 'Leído' },
};

/** The same names as Shelf.ICONS in the backend */
export const SHELF_PICTURES: Record<string, Picture> = {
  book: { icon: BookMarked, color: 'orange', name: 'Libro' },
  heart: { icon: Heart, color: 'pink', name: 'Corazón' },
  star: { icon: Star, color: 'yellow', name: 'Estrella' },
  sun: { icon: Sun, color: 'orange', name: 'Sol' },
  moon: { icon: Moon, color: 'purple', name: 'Luna' },
  coffee: { icon: Coffee, color: 'orange', name: 'Café' },
  sprout: { icon: Sprout, color: 'green', name: 'Brote' },
  flower: { icon: Flower2, color: 'pink', name: 'Flor' },
  church: { icon: Church, color: 'blue', name: 'Iglesia' },
  prayer: { icon: HandHeart, color: 'purple', name: 'Oración' },
  study: { icon: GraduationCap, color: 'blue', name: 'Estudio' },
  gift: { icon: Gift, color: 'green', name: 'Regalo' },
};

export const getShelfPicture = (icon: string) => SHELF_PICTURES[icon] || SHELF_PICTURES.book;

/** So shelves made without choosing an icon don't all look the same */
export const suggestIcon = (used: string[]) =>
  Object.keys(SHELF_PICTURES).find(icon => !used.includes(icon)) || 'book';

export const tint = (color: HighlightColor, opacity = 0.35) => ({ backgroundColor: `hsl(${colorVar(color)} / ${opacity})` });
