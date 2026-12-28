import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { GroupCard } from '@/components/groups/GroupCard';
import { GroupIdeas, type GroupIdea } from '@/components/groups/GroupIdeas';
import { GroupNotes } from '@/components/groups/GroupNotes';
import { JoinGroup } from '@/components/groups/JoinGroup';
import Layout from '@/components/Layout';
import { PageHeader } from '@/components/PageHeader';
import { ProfileNav } from '@/components/ProfileNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useGroupActivities, useGroupMutation, useGroups, type Group } from '@/hooks/useGroups';
import { usePlans } from '@/hooks/usePlans';
import { groupAPI } from '@/services/api';

const NEW_GROUP: GroupIdea = { name: '', description: '' };

const Groups = () => {
  const { data: groups, isPending, isError, refetch } = useGroups();
  const { data: plans = [] } = usePlans();
  const activities = useGroupActivities(groups?.map(group => group.id) || []);
  // What the form of a new group starts with, while it's open
  const [draft, setDraft] = useState<GroupIdea | null>(null);

  const pickIdea = (idea: GroupIdea) => {
    setDraft(idea);
    window.scrollTo({ top: 0 });
  };

  return (
    <Layout>
      <div className="space-y-8">
        <ProfileNav />
        <PageHeader
          title="Grupos de lectura"
          description="Lean el mismo libro y compartan notas al margen."
          action={!draft && <Button onClick={() => setDraft(NEW_GROUP)}><Plus />Crear grupo</Button>}
        />

        {draft && <CreateGroupForm key={draft.name} initial={draft} onCancel={() => setDraft(null)} />}

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-10">
            {isPending && <p role="status" className="text-muted-foreground">Cargando grupos…</p>}
            {isError && (
              <div className="space-y-3">
                <p>No se pudieron cargar tus grupos.</p>
                <Button variant="outline" onClick={() => refetch()}>Intentar otra vez</Button>
              </div>
            )}

            {groups?.length === 0 && (
              <EmptyState title="Todavía no estás en ningún grupo">
                Elige una idea, crea el grupo y comparte su enlace. O pega el que te hayan mandado.
              </EmptyState>
            )}

            {groups && groups.length > 0 && (
              <>
                <section aria-label="Tus grupos">
                  <ul className="grid gap-4 md:grid-cols-2">
                    {groups.map((group, index) => (
                      <li key={group.id}><GroupCard group={group} activity={activities[index]} plans={plans} /></li>
                    ))}
                  </ul>
                </section>
                <GroupNotes groups={groups.map((group, index) => ({ group, activity: activities[index] }))} />
              </>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            <JoinGroup />
            <GroupIdeas onPick={pickIdea} />
          </div>
        </div>
      </div>
    </Layout>
  );
};

const CreateGroupForm = ({ initial, onCancel }: { initial: GroupIdea; onCancel: () => void }) => {
  const navigate = useNavigate();
  const id = useId();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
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
