import type { Highlight } from '@/hooks/useBookHighlights';
import { cn } from '@/lib/utils';

// Notes closer than this share a marker, so markers never overlap
const MARKER_SPACING = 34;

interface NoteMarkersProps {
  highlights: Highlight[];
  positions: Record<string, number>;
  activeId: string | null;
  onOpen: (highlightId: string) => void;
}

/** Counters in the margin, next to the highlights that have notes */
export const NoteMarkers = ({ highlights, positions, activeId, onOpen }: NoteMarkersProps) => {
  const groups: { top: number; highlights: Highlight[] }[] = [];
  highlights
    .filter(highlight => highlight.comments.length > 0 && highlight.id in positions)
    .sort((a, b) => positions[a.id] - positions[b.id])
    .forEach(highlight => {
      const top = positions[highlight.id];
      const last = groups[groups.length - 1];
      if (last && top - last.top < MARKER_SPACING) last.highlights.push(highlight);
      else groups.push({ top, highlights: [highlight] });
    });

  return (
    <>
      {groups.map(group => {
        const count = group.highlights.reduce((sum, highlight) => sum + highlight.comments.length, 0);
        const activeIndex = group.highlights.findIndex(highlight => highlight.id === activeId);
        // Each click on a shared marker opens the next highlight
        const next = group.highlights[(activeIndex + 1) % group.highlights.length];
        return (
          <button
            key={group.highlights[0].id}
            type="button"
            aria-label={`${count} ${count === 1 ? 'nota' : 'notas'} sobre «${next.text.slice(0, 60)}»`}
            onClick={() => onOpen(next.id)}
            className={cn(
              'absolute right-1 flex h-7 min-w-7 items-center justify-center rounded-full rounded-bl-sm border border-border bg-muted px-1.5 text-xs font-semibold tabular-nums text-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              activeIndex >= 0 && 'border-primary bg-primary text-primary-foreground'
            )}
            style={{ top: group.top }}
          >
            {count}
          </button>
        );
      })}
    </>
  );
};
