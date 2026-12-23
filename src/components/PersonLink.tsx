import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface PersonLinkProps {
  person: { id: number; username: string };
  className?: string;
}

/** Someone's name, which opens their profile */
export const PersonLink = ({ person, className }: PersonLinkProps) => (
  <Link
    to={`/people/${person.id}`}
    className={cn('rounded font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
  >
    {person.username}
  </Link>
);
