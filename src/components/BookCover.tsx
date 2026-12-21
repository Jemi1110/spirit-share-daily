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
  className?: string;
}

/** Uploaded books have no cover: draw one with their title, always in the same colour */
export const BookCover = ({ id, title, className }: BookCoverProps) => {
  const hash = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (
    <div
      aria-hidden
      className={cn(
        'relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-r-xl rounded-l-sm p-4 pl-6 ring-1 ring-inset ring-paper/10',
        COVERS[hash % COVERS.length],
        className
      )}
    >
      <span className="absolute inset-y-0 left-0 w-2.5 bg-ink/20" />
      <span className="line-clamp-5 break-words font-serif text-xl leading-tight">{title}</span>
      <span className="h-1.5 w-8 rounded-full bg-brand" />
    </div>
  );
};
