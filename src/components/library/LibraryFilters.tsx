import { Plus } from 'lucide-react';
import { IconBadge } from '@/components/library/IconBadge';
import type { Picture } from '@/components/library/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { LibraryDocument } from '@/utils/library';

export interface LibraryFilter {
  id: string;
  name: string;
  picture: Pick<Picture, 'icon' | 'color'>;
  books: LibraryDocument[];
  /** What the user did with the books, instead of where they saved them */
  isActivity?: boolean;
}

interface LibraryFiltersProps {
  filters: LibraryFilter[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Missing for visitors, who have no shelves */
  onNewShelf?: () => void;
}

/** A column at the side on a computer, and a row that scrolls on a phone */
export const LibraryFilters = ({ filters, selectedId, onSelect, onNewShelf }: LibraryFiltersProps) => {
  const renderFilter = ({ id, name, picture, books }: LibraryFilter) => (
    <li key={id || 'all'} className="shrink-0">
      <button
        type="button"
        aria-pressed={id === selectedId}
        onClick={() => onSelect(id)}
        className={cn(
          'flex max-w-60 items-center gap-2.5 rounded-2xl p-1.5 pr-3.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-full lg:max-w-none lg:gap-3',
          id === selectedId ? 'bg-card shadow-sm ring-1 ring-foreground/15' : 'hover:bg-foreground/5'
        )}
      >
        <IconBadge picture={picture} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="text-xs text-muted-foreground">{books.length}</span>
      </button>
    </li>
  );
  const activity = filters.filter(filter => filter.isActivity);
  const listClass = 'flex gap-1.5 lg:flex-col lg:gap-0.5';

  return (
    <nav aria-label="Estantes" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:block lg:space-y-6 lg:overflow-visible lg:px-0">
      {activity.length > 0 && (
        // On a phone the row starts with all the books
        <div className="order-last">
          <h2 className="mb-2 hidden px-1.5 text-sm text-muted-foreground lg:block">Actividad de lectura</h2>
          <ul className={listClass}>{activity.map(renderFilter)}</ul>
        </div>
      )}
      <div className="flex gap-1.5 lg:block">
        <h2 className="mb-2 hidden px-1.5 text-sm text-muted-foreground lg:block">Estantes</h2>
        <ul className={listClass}>{filters.filter(filter => !filter.isActivity).map(renderFilter)}</ul>
        {onNewShelf && (
          <Button variant="ghost" className="h-11 shrink-0 gap-3 rounded-2xl px-1.5 pr-3.5 lg:mt-0.5 lg:w-full lg:justify-start" onClick={onNewShelf}>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-dashed border-input"><Plus /></span>
            Nuevo estante
          </Button>
        )}
      </div>
    </nav>
  );
};
