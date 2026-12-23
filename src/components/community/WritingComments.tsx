import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Trash2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useProfile } from '@/hooks/useProfile';
import { useWritingComments, type Writing, type WritingKind } from '@/hooks/useWritings';
import { getToken } from '@/services/api';

const MAX_LENGTH = 2000;

/** The conversation under a devotional or an article */
export const WritingComments = ({ kind, writing }: { kind: WritingKind; writing: Writing }) => {
  const { data: comments, isError, refetch, add, remove } = useWritingComments(kind, writing.id);
  const { data: profile } = useProfile();
  const [text, setText] = useState('');
  const section = useRef<HTMLElement>(null);
  const { hash, key } = useLocation();
  const isLoaded = !!comments;

  // Notifications link straight to the conversation
  useEffect(() => {
    if (isLoaded && hash === '#comentarios') section.current?.scrollIntoView();
  }, [isLoaded, hash, key]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate(text.trim(), { onSuccess: () => setText('') });
  };

  return (
    <section ref={section} id="comentarios" aria-labelledby="comments-title" className="mt-12 scroll-mt-24 border-t border-border pt-8">
      <h2 id="comments-title" className="text-xl font-medium tracking-tight">
        Comentarios{comments && comments.length > 0 && <span className="ml-2 text-muted-foreground">{comments.length}</span>}
      </h2>

      {!comments && !isError && <p role="status" className="mt-4 text-muted-foreground">Cargando…</p>}
      {!comments && isError && (
        <div className="mt-4 space-y-3">
          <p>No se pudieron cargar los comentarios.</p>
          <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
        </div>
      )}
      {comments?.length === 0 && (
        <p className="mt-2 text-muted-foreground">Nadie ha comentado todavía. Cuéntale a {writing.user.username} qué te dejó este texto.</p>
      )}

      <ul className="mt-6 space-y-6">
        {comments?.map(comment => {
          const isMine = comment.user.id === profile?.id;
          return (
            <li key={comment.id} className="flex gap-3">
              <PersonAvatar name={comment.user.username} url={comment.user.avatar} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted-foreground">
                  <PersonLink person={comment.user} />
                  {comment.user.id === writing.user.id && <span className="ml-1.5 rounded-full bg-muted px-2 py-0.5 text-xs">Autor</span>}
                  {', '}{formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: es })}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{comment.content}</p>
              </div>
              {/* The author of the text looks after the conversation */}
              {(isMine || writing.user.id === profile?.id) && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mr-2 -mt-1 h-9 w-9 shrink-0"
                  aria-label={isMine ? 'Eliminar tu comentario' : `Eliminar el comentario de ${comment.user.username}`}
                  title="Eliminar"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm('¿Eliminar este comentario? No se puede deshacer.')) remove.mutate(comment.id);
                  }}
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {getToken() ? (
        <form onSubmit={handleSubmit} className="mt-8 space-y-3">
          <Textarea
            aria-label="Tu comentario"
            placeholder="Escribe un comentario"
            value={text}
            onChange={event => setText(event.target.value)}
            maxLength={MAX_LENGTH}
            rows={3}
            className="text-base"
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={!text.trim() || add.isPending}>Comentar</Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="mt-8" asChild><Link to="/auth">Inicia sesión para comentar</Link></Button>
      )}
    </section>
  );
};
