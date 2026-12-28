import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { colorVar } from '@/components/reader/colors';
import { Button } from '@/components/ui/button';
import { useOwnBookHighlights } from '@/hooks/useOwnBookHighlights';
import { getToken } from '@/services/api';
import { getTitle } from '@/utils/library';

/** What the user highlighted in their books, the newest first */
export const BookHighlightList = () => {
  const { highlights, isError, refetch } = useOwnBookHighlights();

  if (isError) {
    return (
      <div className="space-y-3">
        <p>No se pudieron cargar tus subrayados.</p>
        <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
      </div>
    );
  }
  if (getToken() && !highlights) return <p role="status" className="text-muted-foreground">Cargando tus subrayados…</p>;
  if (!highlights?.length) {
    return (
      <EmptyState title="Todavía no has subrayado tus libros" action={<Button asChild><Link to="/bible">Ver tus libros</Link></Button>}>
        Mientras lees, selecciona unas palabras para subrayarlas. Aparecerán aquí.
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {[...highlights].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(highlight => (
        <li key={highlight.id} className="surface relative flex flex-col justify-between gap-5">
          <blockquote className="quote break-words">
            <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}>
              {highlight.highlighted_text}
            </span>
          </blockquote>
          <Link
            to={`/collaborative-reader/${highlight.document_id}?nota=${encodeURIComponent(highlight.id)}`}
            className="truncate text-sm font-medium after:absolute after:inset-0 after:rounded-3xl hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {getTitle({ name: highlight.document_title })}
          </Link>
        </li>
      ))}
    </ul>
  );
};
