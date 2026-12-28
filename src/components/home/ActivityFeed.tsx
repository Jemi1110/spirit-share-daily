import { Link } from 'react-router-dom';
import { ActivityList } from '@/components/ActivityList';
import { Button } from '@/components/ui/button';
import { useActivity } from '@/hooks/useSocial';

/** What friends and the people of the user's groups did in the last two weeks */
export const ActivityFeed = () => {
  const { data: events } = useActivity();
  if (!events) return null;

  return (
    <section aria-labelledby="activity-title" className="space-y-5">
      <div>
        <h2 id="activity-title" className="text-xl font-medium tracking-tight">Tu gente</h2>
        <p className="text-sm text-muted-foreground">Lo que leen y escriben tus amigos y tus grupos.</p>
      </div>

      {events.length === 0 ? (
        <div className="surface flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">Cuando tus amigos y tus grupos lean, subrayen o escriban, lo verás aquí.</p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" asChild><Link to="/friends">Añadir amigos</Link></Button>
            <Button variant="outline" asChild><Link to="/groups">Ver grupos</Link></Button>
          </div>
        </div>
      ) : (
        <ActivityList events={events} />
      )}
    </section>
  );
};
