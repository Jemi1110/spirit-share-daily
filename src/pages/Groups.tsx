import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import Layout from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useGroupMutation, useGroups, type Group } from '@/hooks/useGroups';
import { groupAPI } from '@/services/api';
import { plural } from '@/utils/format';

const MAX_FACES = 4;

const Groups = () => {
  const { data: groups, isPending, isError, refetch } = useGroups();
  const [isCreating, setIsCreating] = useState(false);

  return (
    <Layout>
      <div className="space-y-8">
        <PageHeader
          title="Grupos de lectura"
          description="Lean el mismo libro y compartan notas al margen."
          action={!isCreating && <Button onClick={() => setIsCreating(true)}><Plus />Crear grupo</Button>}
        />

        {isCreating && <CreateGroupForm onCancel={() => setIsCreating(false)} />}

        {isPending && <p role="status" className="text-muted-foreground">Cargando grupos…</p>}
        {isError && (
          <div className="space-y-3">
            <p>No se pudieron cargar tus grupos.</p>
            <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
          </div>
        )}

        {groups?.length === 0 && !isCreating && (
          <EmptyState title="Todavía no estás en ningún grupo">
            Crea uno e invita a tus amigos, o pide el enlace de invitación a alguien que ya tenga grupo.
          </EmptyState>
        )}

        {groups && groups.length > 0 && (
          <ul className="grid gap-4 md:grid-cols-2">
            {groups.map(group => (
              <li key={group.id}>
                <Link
                  to={`/groups/${group.id}`}
                  className="surface flex h-full flex-col transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <h2 className="break-words text-xl font-medium tracking-tight">{group.name}</h2>
                  {group.description && <p className="mt-1 line-clamp-2 break-words text-muted-foreground">{group.description}</p>}
                  <div className="mt-auto flex items-center gap-3 pt-6">
                    <span aria-hidden className="flex -space-x-2">
                      {group.members.slice(0, MAX_FACES).map(member => (
                        <span key={member.id} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-medium uppercase ring-2 ring-card">
                          {member.username.slice(0, 2)}
                        </span>
                      ))}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {plural(group.members.length, 'miembro', 'miembros')}, {plural(group.books.length, 'libro', 'libros')}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  );
};

const CreateGroupForm = ({ onCancel }: { onCancel: () => void }) => {
  const navigate = useNavigate();
  const id = useId();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const create = useGroupMutation(
    (data: { name: string; description: string }) => groupAPI.create(data) as Promise<Group>,
    'No se pudo crear el grupo'
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate(
      { name: name.trim(), description: description.trim() },
      { onSuccess: group => navigate(`/groups/${group.id}`) }
    );
  };

  return (
    <form onSubmit={handleSubmit} className="surface space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${id}-name`}>Nombre del grupo</Label>
        <Input id={`${id}-name`} value={name} onChange={event => setName(event.target.value)} maxLength={100} required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-description`}>Descripción (opcional)</Label>
        <Textarea id={`${id}-description`} value={description} onChange={event => setDescription(event.target.value)} maxLength={500} rows={2} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={!name.trim() || create.isPending}>Crear grupo</Button>
      </div>
    </form>
  );
};

export default Groups;
