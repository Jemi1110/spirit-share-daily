import { differenceInCalendarDays, formatDistanceToNow, startOfYear } from 'date-fns';
import { es } from 'date-fns/locale';
import { Link } from 'react-router-dom';
import { colorVar } from '@/components/reader/colors';
import { getPassagePath } from '@/hooks/useBible';
import { useBibleHighlights } from '@/hooks/useBibleHighlights';
import { useOwnBookHighlights } from '@/hooks/useOwnBookHighlights';
import { getTitle } from '@/utils/library';

/** One of the user's own highlights, from the Bible or a book. A different one each day */
export const HighlightToRemember = () => {
  const { highlights: bibleHighlights } = useBibleHighlights();
  const { highlights: bookHighlights } = useOwnBookHighlights();
  // Waits for both, so it doesn't change while the page loads
  if (!bibleHighlights || !bookHighlights) return null;

  const own = [
    ...bibleHighlights.map(item => ({
      text: item.text, color: item.color, source: item.reference, createdAt: item.created_at,
      to: `${getPassagePath(item.bible_id, item.chapter_id)}?nota=${encodeURIComponent(item.id)}`,
    })),
    ...bookHighlights.map(item => ({
      text: item.highlighted_text, color: item.color, source: getTitle({ name: item.document_title }), createdAt: item.created_at,
      to: `/collaborative-reader/${item.document_id}?nota=${encodeURIComponent(item.id)}`,
    })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (own.length === 0) return null;
  const today = new Date();
  const highlight = own[differenceInCalendarDays(today, startOfYear(today)) % own.length];

  return (
    <section aria-labelledby="highlight-to-remember">
      <Link to={highlight.to} className="surface group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <h2 id="highlight-to-remember" className="font-medium">Para recordar</h2>
        <p className="quote mt-4 line-clamp-5 break-words">
          <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>{highlight.text}</span>
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          <span className="font-medium text-foreground underline-offset-4 group-hover:underline">{highlight.source}</span>, lo subrayaste{' '}
          {formatDistanceToNow(new Date(highlight.createdAt), { addSuffix: true, locale: es })}
        </p>
      </Link>
    </section>
  );
};
