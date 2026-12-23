import { useState } from 'react';
import { Feather, MessageCircle, NotebookPen, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AmenButton } from '@/components/community/AmenButton';
import { IconBadge } from '@/components/library/IconBadge';
import type { Picture } from '@/components/library/icons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PartnerLogo } from '@/components/series/PartnerLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useWritings, type WritingKind } from '@/hooks/useWritings';
import { cn } from '@/lib/utils';
import { formatDate, getReadingMinutes } from '@/utils/format';

const KINDS: Record<WritingKind, { name: string; many: string; picture: Pick<Picture, 'icon' | 'color'> }> = {
  devotionals: { name: 'Devocional', many: 'Devocionales', picture: { icon: NotebookPen, color: 'yellow' } },
  blog: { name: 'Artículo', many: 'Artículos', picture: { icon: Feather, color: 'blue' } },
};

// With fewer, there's nothing to search
const MIN_TO_SEARCH = 5;

/** So "corazon" finds "corazón" */
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** What everyone has written or, with `partnerId`, only what that partner has published */
export const Writings = ({ partnerId }: { partnerId?: string }) => {
  const devotionals = useWritings('devotionals');
  const articles = useWritings('blog');
  const [kind, setKind] = useState<WritingKind | ''>('');
  const [search, setSearch] = useState('');

  if (devotionals.isError || articles.isError) {
    return (
      <div className="space-y-3">
        <p>No se pudieron cargar los textos.</p>
        <Button variant="outline" onClick={() => { devotionals.refetch(); articles.refetch(); }}>Intentar otra vez</Button>
      </div>
    );
  }
  if (!devotionals.data || !articles.data) return <p role="status" className="text-muted-foreground">Cargando…</p>;

  const all = [
    ...devotionals.data.map(writing => ({ ...writing, kind: 'devotionals' as const })),
    ...articles.data.map(writing => ({ ...writing, kind: 'blog' as const })),
  ].filter(writing => !partnerId || writing.partner?.id === partnerId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const words = normalize(search.trim());
  const writings = all.filter(writing => (
    (!kind || writing.kind === kind) && normalize(`${writing.title} ${writing.partner?.name || writing.user.username} ${writing.content}`).includes(words)
  ));

  return (
    <section aria-label="Para leer" className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Tipo de texto" className="flex gap-1.5">
          {[{ id: '' as const, name: 'Todo' }, { id: 'devotionals' as const, name: KINDS.devotionals.many }, { id: 'blog' as const, name: KINDS.blog.many }].map(option => (
            <Button key={option.id} size="sm" variant={kind === option.id ? 'default' : 'outline'} aria-pressed={kind === option.id} onClick={() => setKind(option.id)}>
              {option.name}
            </Button>
          ))}
        </div>
        {all.length >= MIN_TO_SEARCH && (
          <div className="relative min-w-0 flex-1 basis-full sm:basis-40">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Buscar textos" placeholder="Buscar" value={search} onChange={event => setSearch(event.target.value)} className="h-9 rounded-full pl-10 text-sm" />
          </div>
        )}
      </div>

      {writings.length === 0 && (
        <p role="status" className="surface text-muted-foreground">
          {all.length === 0
            ? partnerId ? 'Sus devocionales y artículos aparecerán aquí.' : 'Nadie ha escrito todavía. Responde la pregunta de hoy y sé la primera persona.'
            : 'No hay textos así. Prueba con otra palabra o mira todos.'}
        </p>
      )}

      <ul className="grid gap-4 sm:grid-cols-2">
        {writings.map((writing, index) => {
          // The newest one takes the whole row
          const isFirst = index === 0;
          return (
            <li key={writing.id} className={cn(isFirst && 'sm:col-span-2')}>
              <article className={cn('surface group relative flex h-full flex-col transition-shadow hover:shadow-md', isFirst && 'sm:p-8')}>
                <p className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <IconBadge picture={KINDS[writing.kind].picture} />
                  {KINDS[writing.kind].name}, {getReadingMinutes(writing.content)} min
                </p>
                <h2 className={cn('mt-4 text-balance break-words font-serif leading-[1.1]', isFirst ? 'text-3xl sm:text-5xl' : 'text-2xl')}>
                  <Link
                    to={`/${writing.kind}/${writing.id}`}
                    className="decoration-brand decoration-4 underline-offset-4 after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring group-hover:underline"
                  >
                    {writing.title}
                  </Link>
                </h2>
                <p className={cn('mt-3 max-w-prose break-words text-muted-foreground', isFirst ? 'line-clamp-4' : 'line-clamp-3 text-sm')}>{writing.content}</p>
                <div className="mt-auto flex items-center gap-3 pt-6 text-sm">
                  {writing.partner ? <PartnerLogo partner={writing.partner} /> : <PersonAvatar name={writing.user.username} url={writing.user.avatar} />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{writing.partner?.name || writing.user.username}</span>
                    <span className="block text-xs text-muted-foreground">{formatDate(writing.created_at)}</span>
                  </span>
                  {writing.comment_count > 0 && (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <MessageCircle aria-hidden className="h-4 w-4" />
                      {writing.comment_count}
                      <span className="sr-only">{writing.comment_count === 1 ? 'comentario' : 'comentarios'}</span>
                    </span>
                  )}
                  {/* Above the link that covers the card */}
                  <AmenButton kind={writing.kind} writing={writing} className="relative z-10" />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
