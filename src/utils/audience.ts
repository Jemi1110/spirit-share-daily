import { Globe, Lock, MessagesSquare, Users } from 'lucide-react';

/** Who can see something people put on their profile */
export type Audience = 'everyone' | 'friends' | 'private';

/** The same, or only one group */
export interface GroupAudience {
  visibility: Audience | 'group';
  /** Empty too when the group was deleted */
  group: string | null;
  group_name: string | null;
}

export const AUDIENCES = {
  everyone: { label: 'Todos', Icon: Globe },
  friends: { label: 'Solo amigos', Icon: Users },
  private: { label: 'Solo yo', Icon: Lock },
};

export const getAudience = ({ visibility, group_name }: Pick<GroupAudience, 'visibility' | 'group_name'>) => {
  if (visibility !== 'group') return AUDIENCES[visibility];
  // Without its group, nobody else sees it any more
  return group_name ? { label: group_name, Icon: MessagesSquare } : AUDIENCES.private;
};
