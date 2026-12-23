import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { LOGO_BUBBLE, LOGO_FIRST_HALF, LOGO_SECOND_HALF, LOGO_SIZE, LOGO_STROKE } from '@/utils/logo';

interface LogoProps {
  className?: string;
  /** On an ink surface the bubble is the highlighter's colour, so it doesn't disappear */
  onInk?: boolean;
  /** The second half of the S writes itself */
  animate?: boolean;
}

/** The S of Strahan inside a note, written by two hands. Also the app's icon */
export const LogoMark = ({ className, onInk = false, animate = false }: LogoProps) => (
  <svg viewBox={`0 0 ${LOGO_SIZE} ${LOGO_SIZE}`} aria-hidden className={cn('h-10 w-10 shrink-0', className)}>
    <path d={LOGO_BUBBLE} className={onInk ? 'fill-brand' : 'fill-ink dark:fill-brand'} />
    <g fill="none" strokeWidth={LOGO_STROKE} strokeLinecap="round">
      <path
        d={LOGO_SECOND_HALF}
        pathLength={1}
        strokeDasharray={1}
        className={cn(
          'group-hover:animate-logo-write-again motion-reduce:!animate-none',
          onInk ? 'stroke-ink' : 'stroke-brand dark:stroke-ink',
          animate && 'animate-logo-write'
        )}
      />
      <path d={LOGO_FIRST_HALF} className={onInk ? 'stroke-ink' : 'stroke-paper dark:stroke-ink'} />
    </g>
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
      <span className="font-logo text-[1.6rem] font-semibold leading-none tracking-[-0.03em]">Strahan</span>
    </span>
  );
};
