import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  /** On an ink surface the square is paper, so it doesn't disappear */
  onInk?: boolean;
  /** The highlighter sweeps under the S */
  animate?: boolean;
}

/** The S of Strahan, underlined with the highlighter. Also the app's icon */
export const LogoMark = ({ className, onInk = false, animate = false }: LogoProps) => (
  <svg viewBox="0 0 64 64" aria-hidden className={cn('h-9 w-9 shrink-0', className)}>
    <rect width="64" height="64" rx="16" className={onInk ? 'fill-paper' : 'fill-ink dark:fill-paper'} />
    <rect
      x="16"
      y="40"
      width="32"
      height="9"
      rx="1.5"
      className={cn(
        'origin-left fill-brand [transform-box:fill-box] group-hover:animate-highlight-sweep-again motion-reduce:!animate-none',
        animate && 'animate-highlight-sweep'
      )}
    />
    <text
      x="32"
      y="45"
      textAnchor="middle"
      className={cn(
        'font-serif motion-reduce:!animate-none',
        onInk ? 'fill-ink' : 'fill-paper dark:fill-ink',
        animate && 'animate-ink-in'
      )}
      style={{ fontSize: 46 }}
    >
      S
    </text>
  </svg>
);

// Once per visit: the pages change, the logo stays
let hasPlayed = false;

export const Logo = ({ className, onInk }: Omit<LogoProps, 'animate'>) => {
  const [animate] = useState(() => !hasPlayed);
  useEffect(() => {
    hasPlayed = true;
  }, []);

  return (
    <span className={cn('group flex items-center gap-2.5', className)}>
      <LogoMark onInk={onInk} animate={animate} />
      <span className="font-serif text-3xl leading-none tracking-tight">Strahan</span>
    </span>
  );
};
