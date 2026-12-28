import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const COVERS = [
  'bg-ink text-paper',
  'bg-[#f2a33a] text-ink',
  'bg-[#2f5d50] text-paper',
  'bg-[#f0684f] text-ink',
  'bg-[#3f55c9] text-paper',
  'bg-[#e5dccb] text-ink',
];

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Drawings for the lower half of the cover, in a space of 100 by 150 */
const DRAWINGS: ReactNode[] = [
  // Ripples
  range(6).map(i => <circle key={i} cx="100" cy="150" r={16 + i * 13} />),
  // A rising sun
  <>
    <circle cx="50" cy="128" r="16" fill="currentColor" />
    {range(13).map(i => {
      const angle = Math.PI * (1 + i / 12);
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      return <line key={i} x1={50 + x * 23} y1={128 + y * 23} x2={50 + x * 42} y2={128 + y * 42} />;
    })}
    <line x1="0" y1="128" x2="100" y2="128" />
  </>,
  // Waves
  range(6).map(i => <path key={i} d={`M-10 ${92 + i * 11} q15 -11 30 0 t30 0 t30 0 t30 0`} />),
  // Arches
  range(4).map(i => <path key={i} d={`M${18 + i * 8} 150 V${110 + i * 4} a${32 - i * 8} ${32 - i * 8} 0 0 1 ${64 - i * 16} 0 V150`} />),
  // A branch
  <>
    <path d="M50 150 V74" />
    {range(5).flatMap(i => [1, -1].map(side => (
      <path key={`${i}${side}`} d={`M50 ${138 - i * 13} q${side * 6} -15 ${side * 23} -15 q${side * -3} 14 ${side * -23} 15`} fill="currentColor" fillOpacity="0.35" />
    )))}
  </>,
  // A night sky over the hills
  <>
    {[[18, 78], [40, 92], [66, 74], [84, 96], [28, 108], [56, 106], [78, 114]].map(([x, y]) => (
      <path key={x} d={`M${x} ${y - 4} L${x + 1.2} ${y - 1.2} L${x + 4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4} L${x - 1.2} ${y + 1.2} L${x - 4} ${y} L${x - 1.2} ${y - 1.2}Z`} fill="currentColor" stroke="none" />
    ))}
    <path d="M-5 140 Q25 112 52 134 T105 126 V155 H-5Z" fill="currentColor" fillOpacity="0.6" stroke="none" />
  </>,
];

interface BookCoverProps {
  id: string;
  title: string;
  author?: string;
  /** The picture inside the EPUB, if it had one */
  url?: string | null;
  className?: string;
}

/** The book's own cover. Without one, draws it with the title, always the same for each book */
export const BookCover = ({ id, title, author, url, className }: BookCoverProps) => {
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
          <span className="relative z-[1] line-clamp-4 break-words font-serif text-xl leading-tight">{title}</span>
          <svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMax slice" fill="none" stroke="currentColor" strokeWidth="1.2" className="absolute inset-0 h-full w-full opacity-30">
            {DRAWINGS[Math.floor(hash / COVERS.length) % DRAWINGS.length]}
          </svg>
          {title && author && <span className="relative z-[1] mb-2 truncate text-[0.65rem] font-medium uppercase tracking-wider">{author}</span>}
        </>
      )}
      <span className={cn('absolute inset-y-0 left-0 bg-ink/20', hasPicture ? 'w-1' : 'w-2.5')} />
      <span className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-ink/10 dark:ring-paper/10" />
    </div>
  );
};

/** How much has been read, over the bottom of a cover. Its parent must be `relative` */
export const CoverProgress = ({ percentage }: { percentage: number }) => (percentage > 0 ? (
  <span aria-hidden className="absolute inset-x-3 bottom-1.5 h-1.5 overflow-hidden rounded-full bg-paper/80 ring-1 ring-ink/20">
    <span className="block h-full rounded-full bg-[#2f9e6e]" style={{ width: `${percentage}%` }} />
  </span>
) : null);
