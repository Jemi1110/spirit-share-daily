import { tint, type Picture } from '@/components/library/icons';
import { cn } from '@/lib/utils';

/** An icon on a soft patch of colour */
export const IconBadge = ({ picture: { icon: Icon, color }, className }: { picture: Pick<Picture, 'icon' | 'color'>; className?: string }) => (
  <span aria-hidden style={tint(color)} className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-foreground [&_svg]:h-4 [&_svg]:w-4', className)}>
    <Icon />
  </span>
);
