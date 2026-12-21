import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** The main button of the page */
  action?: ReactNode;
}

export const PageHeader = ({ title, description, action }: PageHeaderProps) => (
  <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div className="min-w-0">
      <h1 className="text-balance break-words text-3xl font-medium tracking-tight lg:text-4xl">{title}</h1>
      {description && <p className="mt-2 max-w-prose text-muted-foreground">{description}</p>}
    </div>
    {action}
  </header>
);
