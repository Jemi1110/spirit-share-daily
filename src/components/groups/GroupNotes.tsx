import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PersonAvatar } from '@/components/PersonAvatar';
import { colorVar } from '@/components/reader/colors';
import type { Group, GroupActivity } from '@/hooks/useGroups';
import { plural } from '@/utils/format';

const MAX_NOTES = 6;

/** The latest highlights of all the groups together */
export const GroupNotes = ({ groups }: { groups: { group: Group; activity: GroupActivity | undefined }[] }) => {
  const notes = groups
    .flatMap(({ group, activity }) => (activity?.highlights || []).map(highlight => ({ ...highlight, group })))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, MAX_NOTES);

  return (
    <section aria-labelledby="group-notes" className="space-y-4">
      <h2 id="group-notes" className="text-xl font-medium tracking-tight">Lo último en tus grupos</h2>
      {notes.length === 0 ? (
        <p className="surface text-muted-foreground">
          Aún no hay notas. Abre un libro del grupo, subraya una frase y elige compartirla con ellos: aparecerá aquí.
        </p>
      ) : (
        <ul className="surface divide-y divide-border p-2 sm:p-3">
          {notes.map(note => (
            <li key={note.id}>
              <Link
                to={`/collaborative-reader/${note.document_id}?grupo=${note.group.id}&nota=${encodeURIComponent(note.id)}`}
                className="flex gap-3 rounded-2xl p-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PersonAvatar name={note.user_name} url={note.group.members.find(member => member.id === note.user)?.avatar} className="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted-foreground">
                    <strong className="font-medium text-foreground">{note.user_name}</strong> en {note.group.name},{' '}
                    {formatDistanceToNow(new Date(note.created_at), { addSuffix: true, locale: es })}
                  </span>
                  <span className="quote mt-1.5 line-clamp-2 text-base">
                    <span className="box-decoration-clone" style={{ backgroundColor: `hsl(${colorVar(note.color)} / 0.3)` }}>{note.highlighted_text}</span>
                  </span>
                  {note.comments.length > 0 && (
                    <span className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MessageCircle aria-hidden className="h-4 w-4" />
                      {plural(note.comments.length, 'respuesta', 'respuestas')}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
