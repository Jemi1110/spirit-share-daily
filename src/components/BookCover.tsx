import { useState } from 'react';
import { cn } from '@/lib/utils';

const COVERS = [
  'bg-ink text-paper',
  'bg-[#f2a33a] text-ink',
  'bg-[#2f5d50] text-paper',
  'bg-[#f0684f] text-ink',
  'bg-[#3f55c9] text-paper',
  'bg-[#e5dccb] text-ink',
];

interface BookCoverProps {
  id: string;
  title: string;
  /** The picture inside the EPUB, if it had one */
  url?: string | null;
  className?: string;
}

/** The book's own cover. Without one, draws it with the title, always in the same colour */
export const BookCover = ({ id, title, url, className }: BookCoverProps) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hash = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  const hasPicture = !!url && url !== failedUrl;
  return (
    <div
      aria-hidden
      className={cn(
        'relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm',
        hasPicture ? 'bg-muted' : cn('p-4 pl-6', COVERS[hash % COVERS.length]),
        className
      )}
    >
      {hasPicture ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <span className="line-clamp-5 break-words font-serif text-xl leading-tight">{title}</span>
          <span className="h-1.5 w-8 rounded-full bg-brand" />
        </>
      )}
      <span className={cn('absolute inset-y-0 left-0 bg-ink/20', hasPicture ? 'w-1' : 'w-2.5')} />
      <span className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-ink/10 dark:ring-paper/10" />
    </div>
  );
};
