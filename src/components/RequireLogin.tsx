import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getToken } from '@/services/api';

/** Sends people without a session to log in, and brings them back afterwards */
export const RequireLogin = ({ children }: { children: ReactNode }) => {
  const { pathname, search } = useLocation();
  if (getToken()) return <>{children}</>;
  return <Navigate to={`/auth?next=${encodeURIComponent(pathname + search)}`} replace />;
};
