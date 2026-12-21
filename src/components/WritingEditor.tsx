import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useWritingMutations, type Writing, type WritingKind } from '@/hooks/useWritings';

interface WritingEditorProps {
  kind: WritingKind;
  /** Missing for a new one */
  writing?: Writing;
  onClose: () => void;
}

export const WritingEditor = ({ kind, writing, onClose }: WritingEditorProps) => {
  const id = useId();
  const [title, setTitle] = useState(writing?.title || '');
  const [content, setContent] = useState(writing?.content || '');
  const { save } = useWritingMutations(kind);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ id: writing?.id, title: title.trim(), content: content.trim() }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-title`}>Título</Label>
        <Input id={`${id}-title`} value={title} onChange={event => setTitle(event.target.value)} required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-content`}>Texto</Label>
        <Textarea
          id={`${id}-content`}
          value={content}
          onChange={event => setContent(event.target.value)}
          className="min-h-64 text-base leading-relaxed"
          required
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!title.trim() || !content.trim() || save.isPending}>
          {writing ? 'Guardar cambios' : 'Publicar'}
        </Button>
      </div>
    </form>
  );
};
