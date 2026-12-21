import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useWritingMutations, type Writing, type WritingKind } from '@/hooks/useWritings';
import { cn } from '@/lib/utils';
import { getToken } from '@/services/api';

/** Tells the author that their text did you good */
export const AmenButton = ({ kind, writing, className }: { kind: WritingKind; writing: Writing; className?: string }) => {
  const navigate = useNavigate();
  const { amen } = useWritingMutations(kind);
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={writing.has_amen}
      disabled={amen.isPending}
      className={cn(writing.has_amen && 'border-transparent bg-brand text-ink hover:bg-brand/80 hover:text-ink', className)}
      onClick={() => (getToken() ? amen.mutate({ id: writing.id, isOn: !writing.has_amen }) : navigate('/auth'))}
    >
      <Heart className={cn(writing.has_amen && 'fill-current')} />
      Amén
      {writing.amen_count > 0 && <span>{writing.amen_count}</span>}
    </Button>
  );
};
