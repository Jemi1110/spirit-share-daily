import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export const EmptyState = ({ title, children, action }: EmptyStateProps) => (
  <div className="surface flex flex-col items-center px-6 py-14 text-center">
    <p className="text-lg font-medium">{title}</p>
    <p className="mt-1 max-w-sm text-muted-foreground">{children}</p>
    {action && <div className="mt-6">{action}</div>}
  </div>
);
