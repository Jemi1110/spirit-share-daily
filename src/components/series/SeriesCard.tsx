import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PartnerLogo } from '@/components/series/PartnerLogo';
import type { Series } from '@/hooks/useSeries';
import { plural } from '@/utils/format';

export const SeriesCard = ({ series }: { series: Series }) => (
  <Link
    to={`/series/${series.id}`}
    className="group flex h-full flex-col overflow-hidden rounded-3xl bg-card transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    {series.cover ? (
      <img src={series.cover} alt="" loading="lazy" className="aspect-video w-full object-cover" />
    ) : (
      <span aria-hidden className="flex aspect-video w-full items-end justify-between bg-ink p-4 text-paper">
        <CalendarDays className="h-6 w-6" />
        <span className="font-dots text-5xl leading-none text-brand">{series.day_count}</span>
      </span>
    )}
    <span className="flex flex-1 flex-col p-4">
      <span className="line-clamp-2 break-words font-medium leading-snug">{series.title}</span>
      <span className="mt-1 text-sm text-muted-foreground">
        {plural(series.day_count, 'día', 'días')}{series.read_count > 0 && `, llevas ${series.read_count}`}
      </span>
      {series.read_count > 0 && (
        <span aria-hidden className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <span className="block h-full rounded-full bg-foreground" style={{ width: `${(series.read_count / series.day_count) * 100}%` }} />
        </span>
      )}
      <span className="mt-auto flex items-center gap-2 pt-4 text-sm">
        <PartnerLogo partner={series.partner} className="h-6 w-6 rounded-lg text-sm" />
        <span className="truncate">{series.partner.name}</span>
      </span>
    </span>
  </Link>
);
