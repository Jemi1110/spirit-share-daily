import { useState } from 'react';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AmenButton } from '@/components/community/AmenButton';
import { WritingComments } from '@/components/community/WritingComments';
import Layout from '@/components/Layout';
import { PersonLink } from '@/components/PersonLink';
import { PartnerLogo } from '@/components/series/PartnerLogo';
import { Button } from '@/components/ui/button';
import { WritingEditor } from '@/components/WritingEditor';
import { useProfile } from '@/hooks/useProfile';
import { useWriting, useWritingMutations, WRITING_KINDS, type WritingKind } from '@/hooks/useWritings';
import { formatDate, getReadingMinutes } from '@/utils/format';

export const WritingDetail = ({ kind }: { kind: WritingKind }) => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: writing, isError } = useWriting(kind, id);
  const { data: profile } = useProfile();
  const { remove } = useWritingMutations(kind);
  const [isEditing, setIsEditing] = useState(false);

  const handleDelete = () => {
    if (!window.confirm(WRITING_KINDS[kind].confirmDelete)) return;
    remove.mutate(id, { onSuccess: () => navigate('/community') });
  };

  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <Link to="/community" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Comunidad
          </Link>
          {writing && profile?.id === writing.user.id && !isEditing && (
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" aria-label="Editar" title="Editar" onClick={() => setIsEditing(true)}><Pencil /></Button>
              <Button variant="ghost" size="icon" aria-label="Eliminar" title="Eliminar" disabled={remove.isPending} onClick={handleDelete}><Trash2 /></Button>
            </div>
          )}
        </div>

        {!writing && !isError && <p role="status" className="mt-8 text-muted-foreground">Cargando…</p>}
        {isError && <p className="mt-8">No se pudo abrir este texto. Puede que su autor lo haya eliminado.</p>}

        {writing && isEditing && (
          <div className="surface mt-6"><WritingEditor kind={kind} writing={writing} onClose={() => setIsEditing(false)} /></div>
        )}
        {writing && !isEditing && (
          <article className="mt-6">
            <h1 className="text-balance break-words font-serif text-5xl leading-[1.1] sm:text-6xl">{writing.title}</h1>
            {writing.partner && (
              <Link to={`/partners/${writing.partner.id}`} className="mt-6 inline-flex items-center gap-3 rounded-xl font-medium underline-offset-4 hover:underline">
                <PartnerLogo partner={writing.partner} />
                {writing.partner.name}
              </Link>
            )}
            <p className="mt-5 text-sm text-muted-foreground">
              <PersonLink person={writing.user} />,{' '}
              {formatDate(writing.created_at)}, {getReadingMinutes(writing.content)} min de lectura
            </p>
            <div className="mt-10 whitespace-pre-wrap break-words text-lg leading-relaxed">{writing.content}</div>
            <AmenButton kind={kind} writing={writing} className="mt-10" />
          </article>
        )}
        {writing && !isEditing && <WritingComments kind={kind} writing={writing} />}
      </div>
    </Layout>
  );
};
