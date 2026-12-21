import { cn } from '@/lib/utils';
import type { Partner } from '@/hooks/useSeries';

/** Square, unlike people, who go in a circle. Without a logo, the first letter */
export const PartnerLogo = ({ partner, className }: { partner: Pick<Partner, 'name' | 'logo'>; className?: string }) => (
  <span aria-hidden className={cn('flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink font-serif text-lg text-paper ring-1 ring-foreground/10', className)}>
    {partner.logo ? <img src={partner.logo} alt="" className="h-full w-full object-cover" /> : partner.name.slice(0, 1).toUpperCase()}
  </span>
);
