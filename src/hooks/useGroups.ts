import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, getToken, groupAPI } from '@/services/api';

export interface Member {
  id: number;
  username: string;
  avatar?: string | null;
}

export interface GroupBook {
  id: string;
  name: string;
  cover_url: string | null;
  owner: Member;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  owner: Member;
  members: Member[];
  books: GroupBook[];
  invite_code: string;
}

export interface GroupInvitation {
  id: string;
  name: string;
  description: string;
  owner: Member;
  member_count: number;
  is_member: boolean;
}

export interface GroupActivity {
  /** Latest highlights shared in the group, most recent activity first */
  highlights: {
    id: string;
    user: number;
    user_name: string;
    document_id: string;
    highlighted_text: string;
    color: string;
    created_at: string;
    comments: { id: string; user_name: string; text: string; created_at: string }[];
  }[];
  highlight_counts: Record<number, number>;
  progress: { user: number; document: string; percentage: number }[];
}

// A refused request gets the same answer again: only network problems are worth retrying
const retry = (failures: number, error: Error) => !(error instanceof ApiError) && failures < 2;

export const useGroups = () => useQuery({
  queryKey: ['groups'],
  queryFn: () => groupAPI.getAll() as Promise<Group[]>,
  enabled: !!getToken(),
  retry,
});

export const useGroup = (id: string) => useQuery({
  queryKey: ['groups', id],
  queryFn: () => groupAPI.getById(id) as Promise<Group>,
  enabled: !!getToken(),
  retry,
});

const activityQuery = (id: string) => ({
  queryKey: ['groups', id, 'activity'],
  queryFn: () => groupAPI.getActivity(id) as Promise<GroupActivity>,
  enabled: !!getToken(),
  retry,
});

export const useGroupActivity = (id: string) => useQuery({ ...activityQuery(id), refetchInterval: 30_000 });

/** The activity of several groups, in the same order */
export const useGroupActivities = (ids: string[]) => useQueries({ queries: ids.map(activityQuery) }).map(query => query.data);

export const useGroupInvitation = (code: string) => useQuery({
  queryKey: ['group-invitation', code],
  queryFn: () => groupAPI.getInvitation(code) as Promise<GroupInvitation>,
  enabled: !!getToken(),
  retry,
});

/** Any change to a group. Shows `errorMessage` if it can't be saved. */
export const useGroupMutation = <TVariables, TResult>(
  save: (variables: TVariables) => Promise<TResult>,
  errorMessage: string
) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: () => {
      // Not awaited: after leaving or deleting a group, its own page can't be refreshed
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: () => toast.error(errorMessage, { description: 'Inténtalo otra vez en un momento.' }),
  });
};
