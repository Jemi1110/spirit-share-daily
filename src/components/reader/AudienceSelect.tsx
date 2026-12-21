import type { Audience } from '@/hooks/useAudience';
import type { Group } from '@/hooks/useGroups';

interface AudienceSelectProps {
  label: string;
  value: Audience;
  groups: Group[];
  onChange: (audience: Audience) => void;
  disabled?: boolean;
  /** Name of the group in `value`, in case the user is no longer in it */
  groupName?: string;
}

export const AudienceSelect = ({ label, value, groups, onChange, disabled, groupName }: AudienceSelectProps) => {
  const isListed = value === 'everyone' || value === 'private' || groups.some(group => group.id === value);
  return (
    <label className="flex shrink-0 items-center gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
        className="h-10 min-w-0 flex-1 truncate rounded-xl border border-foreground/10 bg-muted/70 px-3 text-foreground transition-colors hover:border-foreground/25 hover:bg-muted focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/45 disabled:opacity-60"
      >
        <option value="everyone">Todos los lectores</option>
        {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
        {!isListed && <option value={value}>{groupName || 'Un grupo'}</option>}
        <option value="private">Solo yo</option>
      </select>
    </label>
  );
};
