import { useQuery } from '@tanstack/react-query';
import { userAPI } from '@/services/api';

export interface Profile {
  id: number;
  username: string;
  email: string;
  /** Whether to email them about the meetings of their groups */
  email_notices: boolean;
  bio: string;
  avatar: string | null;
  /** The wide picture behind the photo */
  banner: string | null;
  favorite_author: string;
}

export const useProfile = () => useQuery({
  queryKey: ['profile'],
  queryFn: () => userAPI.getProfile() as Promise<Profile>,
  staleTime: 5 * 60 * 1000,
});
