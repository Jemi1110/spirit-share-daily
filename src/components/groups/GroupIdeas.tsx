import { BookOpen, GraduationCap, Heart, House } from 'lucide-react';
import { IconBadge } from '@/components/library/IconBadge';
import type { Picture } from '@/components/library/icons';

export interface GroupIdea {
  name: string;
  description: string;
}

const IDEAS: (GroupIdea & { picture: Pick<Picture, 'icon' | 'color'>; detail: string })[] = [
  { name: 'En pareja', detail: 'Un capítulo cada noche', description: 'Leemos un capítulo cada noche y nos dejamos notas.', picture: { icon: Heart, color: 'pink' } },
  { name: 'En familia', detail: 'El mismo libro, en cada casa', description: 'Leemos juntos aunque cada quien esté en su casa.', picture: { icon: House, color: 'orange' } },
  { name: 'Club de lectura', detail: 'Un libro al mes', description: 'Un libro al mes. Subraya lo que quieras comentar.', picture: { icon: BookOpen, color: 'blue' } },
  { name: 'Estudio bíblico', detail: 'Un tema cada semana', description: 'Un tema por semana, con preguntas y notas al margen.', picture: { icon: GraduationCap, color: 'purple' } },
];

/** Starting points: each one opens the form already filled in */
export const GroupIdeas = ({ onPick }: { onPick: (idea: GroupIdea) => void }) => (
  <section aria-labelledby="group-ideas" className="surface">
    <h2 id="group-ideas" className="font-medium">Ideas para empezar uno</h2>
    <ul className="-mx-2 mt-3 space-y-0.5">
      {IDEAS.map(({ name, description, detail, picture }) => (
        <li key={name}>
          <button
            type="button"
            onClick={() => onPick({ name, description })}
            className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconBadge picture={picture} className="h-10 w-10" />
            <span className="min-w-0 text-sm">
              <span className="block font-medium">{name}</span>
              <span className="block text-muted-foreground">{detail}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);
