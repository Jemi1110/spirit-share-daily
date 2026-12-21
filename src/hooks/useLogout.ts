import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { authAPI } from '@/services/api';

export const useLogout = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return () => {
    authAPI.logout();
    queryClient.clear(); // What this account had loaded
    navigate('/auth');
  };
};
