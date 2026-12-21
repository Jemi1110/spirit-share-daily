import { SeriesCard } from '@/components/series/SeriesCard';
import { useSeriesList } from '@/hooks/useSeries';

interface SeriesRowProps {
  title: string;
  description?: string;
  /** Only the ones the user has started and not finished */
  onlyStarted?: boolean;
}

/** Devotionals of several days, in a row that scrolls. Nothing when there are none */
export const SeriesRow = ({ title, description, onlyStarted = false }: SeriesRowProps) => {
  const { data = [] } = useSeriesList();
  const list = onlyStarted ? data.filter(series => series.read_count > 0 && series.read_count < series.day_count) : data;
  if (list.length === 0) return null;

  return (
    <section aria-label={title} className="space-y-4">
      <div>
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 py-1.5 [scrollbar-width:none]">
        {list.map(series => <li key={series.id} className="w-60 shrink-0"><SeriesCard series={series} /></li>)}
      </ul>
    </section>
  );
};
