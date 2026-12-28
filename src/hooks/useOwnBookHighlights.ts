import { useQuery } from '@tanstack/react-query';
import { useProfile } from '@/hooks/useProfile';
import { bookHighlightAPI, getToken } from '@/services/api';

export interface OwnBookHighlight {
  id: string;
  user: number;
  document_id: string;
  document_title: string;
  highlighted_text: string;
  color: string;
  created_at: string;
}

/** What the user highlighted in all their books. The backend also sends what others shared */
export const useOwnBookHighlights = () => {
  const { data: profile } = useProfile();
  const { data, isError, refetch } = useQuery({
    queryKey: ['highlights'],
    queryFn: () => bookHighlightAPI.getAll() as Promise<OwnBookHighlight[]>,
    enabled: !!getToken(),
  });
  return { highlights: profile && data?.filter(item => item.user === profile.id), isError, refetch };
};
