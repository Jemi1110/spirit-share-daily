import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, HandHeart, Trash2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GroupAudienceMenu } from '@/components/AudienceMenu';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink } from '@/components/PersonLink';
import { Button } from '@/components/ui/button';
import { usePrayerMutations, usePrayers } from '@/hooks/usePrayers';
import { useProfile } from '@/hooks/useProfile';
import { cn } from '@/lib/utils';
import { getToken } from '@/services/api';
import { getAudience } from '@/utils/audience';
import { plural } from '@/utils/format';

interface PrayersProps {
  onAsk: () => void;
  /** Shows only what was asked in that group */
  groupId?: string;
}

/** What the user can pray for: everything they can see, or only what a group asks */
export const Prayers = ({ onAsk, groupId }: PrayersProps) => {
  const navigate = useNavigate();
  const { data: allPrayers, isError, refetch } = usePrayers();
  const { data: profile } = useProfile();
  const { pray, answer, setAudience, remove } = usePrayerMutations();
  // Notices open the page on the answered ones
  const [searchParams] = useSearchParams();
  const [chosen, setShowAnswered] = useState<boolean | null>(null);
  const showAnswered = chosen ?? searchParams.has('respondidas');
  const prayers = groupId ? allPrayers?.filter(prayer => prayer.group === groupId) : allPrayers;

  const sorted = [...(prayers || [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const answered = sorted.filter(prayer => prayer.is_answered);
  const pending = sorted.filter(prayer => !prayer.is_answered);
  const shown = showAnswered ? answered : pending;

  return (
    <section aria-labelledby="prayers-title" className={cn('surface', !groupId && 'lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto')}>
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h2 id="prayers-title" className="text-xl font-medium tracking-tight">Oremos por</h2>
        {!!prayers?.length && <Button variant="outline" size="sm" onClick={onAsk}><HandHeart />Pedir oración</Button>}
      </div>
      {!prayers && !isError && <p role="status" className="mt-4 text-muted-foreground">Cargando…</p>}
      {isError && (
        <div className="mt-4 space-y-3">
          <p>No se pudieron cargar las peticiones.</p>
          <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
        </div>
      )}
      {prayers && (
        <>
          <div role="group" aria-label="Qué peticiones ver" className="mt-4 flex gap-1.5">
            {[{ name: 'Pendientes', count: pending.length, value: false }, { name: 'Respondidas', count: answered.length, value: true }].map(option => (
              <Button
                key={option.name}
                size="sm"
                variant={showAnswered === option.value ? 'default' : 'outline'}
                aria-pressed={showAnswered === option.value}
                onClick={() => setShowAnswered(option.value)}
              >
                {option.name}<span className="opacity-70">{option.count}</span>
              </Button>
            ))}
          </div>
          {shown.length === 0 && (
            <div className="mt-5 space-y-4">
              <p className="text-muted-foreground">
                {showAnswered
                  ? 'Cuando alguien marque su petición como respondida, la verás aquí para dar gracias.'
                  : groupId
                    ? 'Lo que pidan aquí solo lo verán las personas del grupo.'
                    : 'No hay peticiones por ahora. Si llevas algo en el corazón, compártelo.'}
              </p>
              {!showAnswered && prayers.length === 0 && <Button variant="outline" onClick={onAsk}><HandHeart />Pedir oración</Button>}
            </div>
          )}
        </>
      )}

      <ul className="divide-y divide-border">
        {shown.map(prayer => {
          const isMine = prayer.user.id === profile?.id;
          const audience = getAudience(prayer);
          return (
            <li key={prayer.id} className="py-5 last:pb-0">
              <div className="flex items-center gap-3">
                <PersonAvatar name={prayer.user.username} url={prayer.user.avatar} />
                <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  <PersonLink person={prayer.user} />,{' '}
                  {formatDistanceToNow(new Date(prayer.created_at), { addSuffix: true, locale: es })}
                </p>
                {isMine && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="-mr-2 h-9 w-9"
                    aria-label={`Eliminar «${prayer.title}»`}
                    title="Eliminar"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm('¿Eliminar esta petición? No se puede deshacer.')) remove.mutate(prayer.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
              <h3 className="mt-3 break-words font-medium">{prayer.title}</h3>
              {prayer.description && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{prayer.description}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                {isMine ? (
                  <Button variant="outline" size="sm" disabled={answer.isPending} onClick={() => answer.mutate({ id: prayer.id, isAnswered: !prayer.is_answered })}>
                    {prayer.is_answered ? 'Volver a pendientes' : <><Check />Fue respondida</>}
                  </Button>
                ) : !prayer.is_answered && (prayer.has_prayed ? (
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3 font-medium text-ink"><Check className="h-4 w-4" />Oraste por esto</span>
                ) : (
                  <Button variant="outline" size="sm" disabled={pray.isPending} onClick={() => (getToken() ? pray.mutate(prayer.id) : navigate('/auth'))}>
                    <HandHeart />Oré por esto
                  </Button>
                ))}
                {prayer.prayer_count > 0 && (
                  <span className="text-muted-foreground">{plural(prayer.prayer_count, 'persona oró', 'personas oraron')}</span>
                )}
                {isMine ? (
                  <div className="-ml-3 min-w-0">
                    <GroupAudienceMenu value={prayer} disabled={setAudience.isPending} onChange={({ visibility, group }) => setAudience.mutate({ id: prayer.id, visibility, group })} />
                  </div>
                ) : !groupId && prayer.visibility !== 'everyone' && (
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    <audience.Icon aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="truncate">{prayer.visibility === 'friends' ? 'Para sus amigos' : audience.label}</span>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
