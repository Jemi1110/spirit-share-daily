import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Writings } from '@/components/community/Writings';
import Layout from '@/components/Layout';
import { PartnerLogo } from '@/components/series/PartnerLogo';
import { SeriesCard } from '@/components/series/SeriesCard';
import { Button } from '@/components/ui/button';
import { usePartner, useSeriesList } from '@/hooks/useSeries';
import { ApiError } from '@/services/api';

/** Who a partner is, and everything it has published */
const PartnerDetail = () => {
  const { id = '' } = useParams();
  const { data: partner, error, refetch } = usePartner(id);
  const { data: allSeries = [] } = useSeriesList();
  const series = allSeries.filter(item => item.partner.id === id);
  const isMissing = error instanceof ApiError && error.status === 404;

  return (
    <Layout>
      <Link to="/community" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Comunidad
      </Link>
      {!partner && !error && <p role="status" className="mt-8 text-muted-foreground">Cargando…</p>}
      {!partner && error && (
        <div className="mt-8 space-y-4">
          <p>{isMissing ? 'Esta página ya no está disponible.' : 'No se pudo abrir esta página.'}</p>
          {!isMissing && <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>}
        </div>
      )}
      {partner && (
        <div className="mt-6 space-y-10">
          <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <PartnerLogo partner={partner} className="h-20 w-20 rounded-3xl text-4xl" />
            <div className="min-w-0">
              <h1 className="break-words text-3xl font-medium tracking-tight lg:text-4xl">{partner.name}</h1>
              {partner.about && <p className="mt-2 max-w-prose whitespace-pre-wrap break-words text-muted-foreground">{partner.about}</p>}
              {partner.website && (
                <Button variant="outline" size="sm" className="mt-4" asChild>
                  <a href={partner.website} target="_blank" rel="noopener noreferrer">Visitar su página<ExternalLink /></a>
                </Button>
              )}
            </div>
          </header>
          {series.length > 0 && (
            <section aria-labelledby="partner-series" className="space-y-4">
              <h2 id="partner-series" className="text-xl font-medium tracking-tight">Planes devocionales</h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {series.map(item => <li key={item.id}><SeriesCard series={item} /></li>)}
              </ul>
            </section>
          )}
          <Writings partnerId={partner.id} />
        </div>
      )}
    </Layout>
  );
};

export default PartnerDetail;
