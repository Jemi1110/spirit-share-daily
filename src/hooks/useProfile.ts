import { useQuery } from '@tanstack/react-query';
import { userAPI } from '@/services/api';

export interface Profile {
  id: number;
  username: string;
  email: string;
  bio: string;
  avatar: string | null;
}

export const useProfile = () => useQuery({
  queryKey: ['profile'],
  queryFn: () => userAPI.getProfile() as Promise<Profile>,
  staleTime: 5 * 60 * 1000,
});
