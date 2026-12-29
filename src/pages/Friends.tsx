import { useEffect, useState, type ReactNode } from 'react';
import { Check, Search, UserPlus, X } from 'lucide-react';
import Layout from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { ProfileNav } from '@/components/ProfileNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type Friendship, type Person, useFriendActions, useFriends, usePeopleSearch } from '@/hooks/useSocial';

const SEARCH_DELAY_MS = 300;

const PersonRow = ({ person, children }: { person: Person; children?: ReactNode }) => (
  <li className="flex min-h-14 items-center gap-3 py-2">
    <PersonAvatar name={person.username} url={person.avatar} className="h-10 w-10" />
    <span className="min-w-0 flex-1 truncate"><PersonLink person={person} /></span>
    {children}
  </li>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="surface space-y-2">
    <h2 className="font-medium">{title}</h2>
    <ul className="divide-y divide-border">{children}</ul>
  </section>
);

/** Find people, answer their requests and see who the user's friends are */
const Friends = () => {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const { data } = useFriends();
  const { data: results = [], isFetching } = usePeopleSearch(search);
  const { add, accept, remove } = useFriendActions();

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // What each person found already is to the user
  const relation = (userId: number): ['friend' | 'received' | 'sent', Friendship] | null => {
    for (const kind of ['friends', 'received', 'sent'] as const) {
      const friendship = data?.[kind].find(item => item.user.id === userId);
      if (friendship) return [kind === 'friends' ? 'friend' : kind, friendship];
    }
    return null;
  };

  return (
    <Layout>
      <ProfileNav />
      <div className="mx-auto mt-8 max-w-2xl space-y-8">
        <PageHeader
          title="Amigos"
          description="Tus amigos ven si hiciste tu devocional, si leíste hoy, tu racha y los libros que lees. También pueden recordarte leer o hacer el devocional, y tú a ellos."
        />

        <section className="space-y-3">
          <label htmlFor="people-search" className="font-medium">Buscar personas</label>
          <div className="relative">
            <Search aria-hidden className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="people-search"
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Su nombre de usuario"
              autoComplete="off"
              className="h-12 rounded-full pl-11"
            />
          </div>
          {search.trim().length >= 2 && (
            <div className="surface py-2" aria-live="polite">
              {results.length === 0 ? (
                <p className="py-3 text-muted-foreground">{isFetching ? 'Buscando…' : 'No encontramos a nadie con ese nombre.'}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {results.map(person => {
                    const [kind, friendship] = relation(person.id) || [];
                    return (
                      <PersonRow key={person.id} person={person}>
                        {kind === 'friend' && <span className="text-sm text-muted-foreground">Ya es tu amigo</span>}
                        {kind === 'sent' && <span className="text-sm text-muted-foreground">Solicitud enviada</span>}
                        {kind === 'received' && (
                          <Button size="sm" onClick={() => accept.mutate(friendship!.id)}><Check />Aceptar</Button>
                        )}
                        {!kind && (
                          <Button size="sm" variant="outline" disabled={add.isPending} onClick={() => add.mutate(person.username)}>
                            <UserPlus />
                            Añadir
                          </Button>
                        )}
                      </PersonRow>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>

        {data && data.received.length > 0 && (
          <Section title="Quieren ser tus amigos">
            {data.received.map(friendship => (
              <PersonRow key={friendship.id} person={friendship.user}>
                <Button size="sm" onClick={() => accept.mutate(friendship.id)}><Check />Aceptar</Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9"
                  aria-label={`Rechazar a ${friendship.user.username}`}
                  onClick={() => remove.mutate(friendship.id)}
                >
                  <X />
                </Button>
              </PersonRow>
            ))}
          </Section>
        )}

        {data && (
          <Section title={data.friends.length > 0 ? `Tus amigos (${data.friends.length})` : 'Tus amigos'}>
            {data.friends.length === 0 && (
              <li className="py-3 text-muted-foreground">Busca a alguien por su nombre de usuario para añadirlo.</li>
            )}
            {data.friends.map(friendship => (
              <PersonRow key={friendship.id} person={friendship.user}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm(`¿Dejar de ser amigo de ${friendship.user.username}?`)) remove.mutate(friendship.id);
                  }}
                >
                  Quitar
                </Button>
              </PersonRow>
            ))}
          </Section>
        )}

        {data && data.sent.length > 0 && (
          <Section title="Solicitudes enviadas">
            {data.sent.map(friendship => (
              <PersonRow key={friendship.id} person={friendship.user}>
                <Button size="sm" variant="ghost" onClick={() => remove.mutate(friendship.id)}>Cancelar</Button>
              </PersonRow>
            ))}
          </Section>
        )}
      </div>
    </Layout>
  );
};

export default Friends;
