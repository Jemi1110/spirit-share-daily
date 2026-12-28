import type { ReactNode } from 'react';
import { Library, Plus, Upload, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IconBadge } from '@/components/library/IconBadge';
import { getShelfPicture, STATUS_PICTURES, type Picture } from '@/components/library/icons';
import { UploadLabel } from '@/components/library/UploadLabel';
import { PersonAvatar } from '@/components/PersonAvatar';
import { useGroups } from '@/hooks/useGroups';
import { STATUSES, useShelves } from '@/hooks/useLibrary';
import { useProfile } from '@/hooks/useProfile';
import { cn } from '@/lib/utils';

const itemClass = 'flex w-full items-center gap-3 rounded-2xl p-1.5 pr-3 text-left text-sm font-medium transition-colors hover:bg-foreground/5';
const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

interface HomeSidebarProps {
  isUploading: boolean;
  onUpload: (file: File) => void;
  className?: string;
}

/** Shortcuts to the user's people, books and groups. Only on a computer: a phone has them in its sections */
export const HomeSidebar = ({ isUploading, onUpload, className }: HomeSidebarProps) => {
  const { data: profile } = useProfile();
  const { data: shelves = [] } = useShelves();
  const { data: groups = [] } = useGroups();

  return (
    <nav aria-label="Accesos" className={cn('space-y-6', className)}>
      <ul className="space-y-0.5">
        <li>
          <Link to="/profile" className={cn(itemClass, focusRing)}>
            <PersonAvatar name={profile?.username || ''} url={profile?.avatar} className="h-8 w-8" />
            <span className="truncate">{profile?.username || 'Tu perfil'}</span>
          </Link>
        </li>
        <Shortcut to="/friends" picture={{ icon: UserPlus, color: 'pink' }}>Amigos</Shortcut>
        <Shortcut to="/groups" picture={{ icon: Users, color: 'purple' }}>Grupos</Shortcut>
      </ul>

      <Section title="Libros">
        <Shortcut to="/bible" picture={{ icon: Library, color: 'orange' }}>Todos los libros</Shortcut>
        {STATUSES.map(({ id, group }) => (
          <Shortcut key={id} to={`/bible?estante=${id}`} picture={STATUS_PICTURES[id]}>{group}</Shortcut>
        ))}
        {shelves.map(shelf => (
          <Shortcut key={shelf.id} to={`/bible?estante=${shelf.id}`} picture={getShelfPicture(shelf.icon)} count={shelf.books.length}>{shelf.name}</Shortcut>
        ))}
        <li>
          <UploadLabel isUploading={isUploading} onUpload={onUpload} className={itemClass}>
            <DashedIcon><Upload /></DashedIcon>
            {isUploading ? 'Subiendo…' : 'Importar un archivo'}
          </UploadLabel>
        </li>
      </Section>

      <Section title="Grupos de lectura">
        {groups.map(group => (
          <Shortcut key={group.id} to={`/groups/${group.id}`} picture={{ icon: Users, color: 'blue' }}>{group.name}</Shortcut>
        ))}
        <li>
          <Link to="/groups" className={cn(itemClass, focusRing)}><DashedIcon><Plus /></DashedIcon>Crear un grupo</Link>
        </li>
      </Section>
    </nav>
  );
};

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="mb-2 px-1.5 text-sm text-muted-foreground">{title}</h2>
    <ul className="space-y-0.5">{children}</ul>
  </section>
);

const DashedIcon = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-dashed border-input [&_svg]:h-4 [&_svg]:w-4">{children}</span>
);

const Shortcut = ({ to, picture, count, children }: { to: string; picture: Pick<Picture, 'icon' | 'color'>; count?: number; children: ReactNode }) => (
  <li>
    <Link to={to} className={cn(itemClass, focusRing)}>
      <IconBadge picture={picture} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground">{count}</span>}
    </Link>
  </li>
);
