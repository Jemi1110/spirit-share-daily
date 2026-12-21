import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { useGroupInvitation, useGroupMutation, type GroupInvitation } from '@/hooks/useGroups';
import { ApiError, groupAPI } from '@/services/api';

const GroupInvite = () => {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { data: group, error, refetch } = useGroupInvitation(code);
  const join = useGroupMutation(
    (inviteCode: string) => groupAPI.join(inviteCode) as Promise<GroupInvitation>,
    'No pudiste unirte al grupo'
  );

  const isInvalid = error instanceof ApiError && error.status === 404;

  return (
    <Layout>
      <div className="mx-auto max-w-md py-12 text-center">
        {!group && !error && <p role="status" className="text-muted-foreground">Abriendo la invitación…</p>}

        {error && (
          <div className="space-y-4">
            <p>
              {isInvalid
                ? 'Esta invitación ya no funciona. Pide un enlace nuevo a alguien del grupo.'
                : 'No se pudo abrir la invitación. Revisa tu conexión.'}
            </p>
            {isInvalid
              ? <Button variant="outline" asChild><Link to="/groups">Ver mis grupos</Link></Button>
              : <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>}
          </div>
        )}

        {group && (
          <div className="surface space-y-6 p-10">
            <div>
              <p className="text-sm text-muted-foreground">{group.owner.username} te invita a leer en</p>
              <h1 className="mt-2 text-balance break-words text-3xl font-medium tracking-tight">{group.name}</h1>
              {group.description && <p className="mt-2">{group.description}</p>}
              <p className="mt-2 text-sm text-muted-foreground">
                {group.member_count} {group.member_count === 1 ? 'miembro' : 'miembros'}
              </p>
            </div>
            {group.is_member ? (
              <Button asChild><Link to={`/groups/${group.id}`}>Abrir el grupo</Link></Button>
            ) : (
              <>
                <Button
                  disabled={join.isPending}
                  onClick={() => join.mutate(code, { onSuccess: joined => navigate(`/groups/${joined.id}`) })}
                >
                  Unirme al grupo
                </Button>
                <p className="text-sm text-muted-foreground">
                  Los miembros verán tu nombre y cuánto has avanzado en los libros del grupo.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default GroupInvite;
