import { cn } from '@/lib/utils';

/** The first letters of someone's name, in a circle */
export const PersonAvatar = ({ name, className }: { name: string; className?: string }) => (
  <span
    aria-hidden
    className={cn(
      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium uppercase text-foreground',
      className
    )}
  >
    {name.slice(0, 2)}
  </span>
);
