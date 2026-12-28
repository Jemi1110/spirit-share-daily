import { ChevronDown, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useGroups } from '@/hooks/useGroups';
import { AUDIENCES, getAudience, type Audience, type GroupAudience } from '@/utils/audience';

interface MenuProps<T> {
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

interface Option {
  id: string;
  label: string;
  Icon: LucideIcon;
}

const OPTIONS = (Object.keys(AUDIENCES) as Audience[]).map(id => ({ id, ...AUDIENCES[id] }));

const OptionsMenu = ({ value, options, current, onChange, disabled }: MenuProps<string> & { options: Option[]; current: Omit<Option, 'id'> }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="sm" disabled={disabled} aria-label={`Quién puede verlo: ${current.label}`} className="min-w-0">
        <current.Icon /><span className="max-w-40 truncate">{current.label}</span><ChevronDown />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-h-80 w-60 overflow-y-auto rounded-2xl p-2">
      <DropdownMenuLabel className="px-3 font-normal text-muted-foreground">¿Quién puede verlo?</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
        {options.map(({ id, label, Icon }) => (
          <DropdownMenuRadioItem key={id} value={id} className="h-11 rounded-xl">
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Chooses who can see something */
export const AudienceMenu = ({ value, onChange, disabled }: MenuProps<Audience>) => (
  <OptionsMenu value={value} options={OPTIONS} current={AUDIENCES[value]} onChange={id => onChange(id as Audience)} disabled={disabled} />
);

/** The same, with the user's groups */
export const GroupAudienceMenu = ({ value, onChange, disabled }: MenuProps<GroupAudience>) => {
  const { data: groups = [] } = useGroups();
  const options = [
    ...OPTIONS.slice(0, -1),
    ...groups.map(group => ({ ...getAudience({ visibility: 'group', group_name: group.name }), id: group.id })),
    ...OPTIONS.slice(-1),
  ];
  return (
    <OptionsMenu
      value={value.visibility === 'group' ? value.group || '' : value.visibility}
      options={options}
      current={getAudience(value)}
      disabled={disabled}
      onChange={id => {
        const group = groups.find(item => item.id === id);
        onChange(group
          ? { visibility: 'group', group: group.id, group_name: group.name }
          : { visibility: id as Audience, group: null, group_name: null });
      }}
    />
  );
};
