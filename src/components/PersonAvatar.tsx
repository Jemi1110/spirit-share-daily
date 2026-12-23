import { useState } from 'react';
import { cn } from '@/lib/utils';

interface PersonAvatarProps {
  name: string;
  /** Their photo, if they have one */
  url?: string | null;
  className?: string;
}

/** Someone's photo in a circle, or the first letters of their name */
export const PersonAvatar = ({ name, url, className }: PersonAvatarProps) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium uppercase text-foreground',
        className
      )}
    >
      {url && url !== failedUrl
        ? <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} className="h-full w-full object-cover" />
        : name.slice(0, 2)}
    </span>
  );
};
