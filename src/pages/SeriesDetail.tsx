import { useRef } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Layout from '@/components/Layout';
import { PartnerLogo } from '@/components/series/PartnerLogo';
import { Button } from '@/components/ui/button';
import { getBiblePosition, getPassagePath, useAvailableBibleId } from '@/hooks/useBible';
import { useReadDay, useSeries, type SeriesDay } from '@/hooks/useSeries';
import { cn } from '@/lib/utils';
import { ApiError, getToken } from '@/services/api';
import { getChapterName } from '@/utils/bibleCanon';
import { plural } from '@/utils/format';

const Passage = ({ book, chapter, verses }: SeriesDay) => {
  const position = getBiblePosition();
  // The link doesn't wait for the list of versions
  const bibleId = useAvailableBibleId(position.bibleId) || position.bibleId;
  if (!book || !chapter) return null;
  const chapterId = `${book}.${chapter}`;
  return (
    <Button variant="outline" asChild>
      <Link to={getPassagePath(bibleId, chapterId, verses.split('-')[0] || undefined)}>
        <BookOpen />
        Leer {getChapterName(chapterId)}{verses && `:${verses}`}
      </Link>
    </Button>
  );
};

/** A devotional of several days, one day at a time */
const SeriesDetail = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: series, error, refetch } = useSeries(id);
  const readDay = useReadDay(id);
  const text = useRef<HTMLElement>(null);

  if (!series) {
    const isMissing = error instanceof ApiError && error.status === 404;
    return (
      <Layout>
        {!error && <p role="status" className="text-muted-foreground">Cargando…</p>}
        {error && (
          <div className="space-y-4">
            <p>{isMissing ? 'Este plan ya no está disponible.' : 'No se pudo abrir el plan.'}</p>
            {isMissing
              ? <Button variant="outline" asChild><Link to="/community">Ir a Comunidad</Link></Button>
              : <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>}
          </div>
        )}
      </Layout>
    );
  }

  const { days, partner } = series;
  // The one in the address or, without it, the first one left to read
  const day = days.find(item => String(item.number) === searchParams.get('dia')) || days.find(item => !item.is_read) || days[0];
  const next = days[days.indexOf(day) + 1];

  const openDay = (number: number) => {
    setSearchParams({ dia: String(number) }, { replace: true });
    text.current?.scrollIntoView();
  };
  const handleRead = () => {
    if (!getToken()) return navigate('/auth');
    // Stays on this day while it's being saved, even if it was only the first one left
    setSearchParams({ dia: String(day.number) }, { replace: true });
    readDay.mutate({ day: day.number, isRead: !day.is_read }, { onSuccess: () => !day.is_read && next && openDay(next.number) });
  };

  return (
    <Layout>
      <Link to="/community" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Comunidad
      </Link>

      <header className="surface-ink mt-4 grid gap-6 overflow-hidden sm:p-8 lg:grid-cols-[1fr_20rem] lg:items-center">
        <div className="min-w-0">
          <h1 className="text-balance break-words font-serif text-4xl leading-[1.1] sm:text-5xl">{series.title}</h1>
          {series.description && <p className="mt-4 max-w-prose whitespace-pre-wrap break-words text-paper/75">{series.description}</p>}
          <Link to={`/partners/${partner.id}`} className="mt-6 inline-flex items-center gap-3 rounded-xl underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            <PartnerLogo partner={partner} className="ring-paper/20" />
            {partner.name}
          </Link>
        </div>
        {series.cover && <img src={series.cover} alt="" className="aspect-video w-full rounded-2xl object-cover" />}
      </header>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="Días" className="min-w-0 lg:sticky lg:top-24">
          <p className="text-sm text-muted-foreground">
            {series.read_count === series.day_count ? '¡Lo terminaste!' : `${series.read_count} de ${plural(series.day_count, 'día', 'días')}`}
          </p>
          <ol className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:max-h-[60vh] lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:px-1">
            {days.map(item => (
              <li key={item.number} className="shrink-0">
                <button
                  type="button"
                  aria-current={item === day ? 'step' : undefined}
                  onClick={() => openDay(item.number)}
                  className={cn(
                    'flex max-w-60 items-center gap-3 rounded-2xl p-1.5 pr-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-full lg:max-w-none',
                    item === day ? 'bg-card font-medium shadow-sm ring-1 ring-foreground/15' : 'hover:bg-foreground/5'
                  )}
                >
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', item.is_read ? 'bg-brand text-ink' : 'bg-muted')}>
                    {item.is_read ? <Check aria-label="Leído" className="h-4 w-4" /> : item.number}
                  </span>
                  <span className="truncate">{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <article ref={text} className="min-w-0 max-w-2xl scroll-mt-24">
          <p className="text-sm text-muted-foreground">Día {day.number}</p>
          <h2 className="mt-1 text-balance break-words font-serif text-3xl leading-tight sm:text-4xl">{day.title}</h2>
          <div className="mt-5"><Passage {...day} /></div>
          <div className="mt-8 whitespace-pre-wrap break-words text-lg leading-relaxed">{day.content}</div>
          <div className="mt-10 flex flex-wrap gap-2">
            <Button variant={day.is_read ? 'outline' : 'brand'} size="lg" disabled={readDay.isPending} onClick={handleRead}>
              <Check />
              {day.is_read ? 'Leído. Desmarcar' : 'Ya lo leí'}
            </Button>
            {next && <Button variant="ghost" size="lg" onClick={() => openDay(next.number)}>Día {next.number}<ArrowRight /></Button>}
          </div>
        </article>
      </div>
    </Layout>
  );
};

export default SeriesDetail;
