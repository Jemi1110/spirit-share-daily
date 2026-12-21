import { MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export interface BookActions {
  onEdit: () => void;
  onShare: () => void;
  onDelete: () => void;
}

const itemClass = 'h-11 gap-3 rounded-xl px-3';

/** What only the person who uploaded the book can do */
export const BookMenu = ({ title, onEdit, onShare, onDelete }: BookActions & { title: string }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon" className="-mr-2 -mt-1.5 h-9 w-9 shrink-0" aria-label={`Opciones de ${title}`} title="Opciones">
        <MoreHorizontal />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2">
      <DropdownMenuItem className={itemClass} onSelect={onEdit}><Pencil className="h-4 w-4" />Editar título y autor</DropdownMenuItem>
      <DropdownMenuItem className={itemClass} onSelect={onShare}><Share2 className="h-4 w-4" />Compartir</DropdownMenuItem>
      <DropdownMenuItem className={`${itemClass} text-destructive focus:text-destructive`} onSelect={onDelete}><Trash2 className="h-4 w-4" />Eliminar</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
