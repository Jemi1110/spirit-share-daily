import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { IconBadge } from '@/components/library/IconBadge';
import { SHELF_PICTURES, suggestIcon } from '@/components/library/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useShelfMutations, type Shelf } from '@/hooks/useLibrary';
import { cn } from '@/lib/utils';
import { documentAPI } from '@/services/api';
import { getTitle, type LibraryDocument } from '@/utils/library';

interface FormDialogProps {
  title: string;
  isSaving: boolean;
  fields: { label: string; value: string; onChange: (value: string) => void; maxLength: number; required?: boolean }[];
  children?: ReactNode;
  onSave: () => void;
  onClose: () => void;
}

const FormDialog = ({ title, isSaving, fields, children, onSave, onClose }: FormDialogProps) => {
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave();
  };

  return (
    <Dialog open onOpenChange={isOpen => !isOpen && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          {fields.map(({ label, value, onChange, maxLength, required }) => (
            <div key={label} className="space-y-2">
              <Label htmlFor={`${id}-${label}`}>{label}</Label>
              <Input id={`${id}-${label}`} value={value} maxLength={maxLength} required={required} onChange={event => onChange(event.target.value)} />
            </div>
          ))}
          {children}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={isSaving || fields.some(field => field.required && !field.value.trim())}>Guardar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface ShelfDialogProps {
  /** The one to change. Without it, makes a new one */
  shelf?: Shelf;
  shelves: Shelf[];
  onSaved?: (shelf: Shelf) => void;
  onClose: () => void;
}

export const ShelfDialog = ({ shelf, shelves, onSaved, onClose }: ShelfDialogProps) => {
  const [name, setName] = useState(shelf?.name || '');
  const [icon, setIcon] = useState(shelf?.icon || suggestIcon(shelves.map(item => item.icon)));
  const { save } = useShelfMutations();
  const handleSave = () => save.mutate({ id: shelf?.id, name: name.trim(), icon }, {
    onSuccess: saved => {
      onSaved?.(saved);
      onClose();
    },
  });

  return (
    <FormDialog
      title={shelf ? 'Editar estante' : 'Nuevo estante'}
      isSaving={save.isPending}
      fields={[{ label: 'Nombre', value: name, onChange: setName, maxLength: 60, required: true }]}
      onSave={handleSave}
      onClose={onClose}
    >
      <div role="group" aria-label="Icono" className="space-y-2">
        <p aria-hidden className="text-sm font-medium">Icono</p>
        <div className="grid grid-cols-6 gap-2">
          {Object.entries(SHELF_PICTURES).map(([id, picture]) => (
            <button
              key={id}
              type="button"
              aria-label={picture.name}
              title={picture.name}
              aria-pressed={icon === id}
              onClick={() => setIcon(id)}
              className={cn(
                'rounded-2xl ring-offset-2 ring-offset-background hover:ring-2 hover:ring-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                icon === id && 'ring-2 ring-foreground hover:ring-foreground'
              )}
            >
              <IconBadge picture={picture} className="h-12 w-full rounded-2xl [&_svg]:h-5 [&_svg]:w-5" />
            </button>
          ))}
        </div>
      </div>
    </FormDialog>
  );
};

export const EditBookDialog = ({ book, onClose }: { book: LibraryDocument; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState(getTitle(book));
  const [author, setAuthor] = useState(book.author);
  const save = useMutation({
    mutationFn: () => documentAPI.update(book.id, { name: name.trim(), author: author.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      onClose();
    },
    onError: () => toast.error('No se pudieron guardar los cambios. Inténtalo otra vez.'),
  });

  return (
    <FormDialog
      title="Editar libro"
      isSaving={save.isPending}
      fields={[
        { label: 'Título', value: name, onChange: setName, maxLength: 255, required: true },
        { label: 'Autor', value: author, onChange: setAuthor, maxLength: 255 },
      ]}
      onSave={() => save.mutate()}
      onClose={onClose}
    />
  );
};
