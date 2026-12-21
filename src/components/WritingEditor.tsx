import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { usePartners } from '@/hooks/useSeries';
import { useWritingMutations, type Writing, type WritingKind } from '@/hooks/useWritings';

interface WritingEditorProps {
  kind: WritingKind;
  /** Missing for a new one */
  writing?: Writing;
  /** What the text answers, to help them start */
  question?: string;
  onClose: () => void;
}

export const WritingEditor = ({ kind, writing, question, onClose }: WritingEditorProps) => {
  const id = useId();
  const [title, setTitle] = useState(writing?.title || '');
  const [content, setContent] = useState(writing?.content || '');
  const [partnerId, setPartnerId] = useState('');
  const { data: partners = [] } = usePartners();
  // It's chosen once, when publishing
  const ownPartners = writing ? [] : partners.filter(partner => partner.can_publish);
  const { save } = useWritingMutations(kind);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ id: writing?.id, title: title.trim(), content: content.trim(), ...(partnerId && { partner_id: partnerId }) }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {question && <p className="rounded-2xl bg-muted px-4 py-3 font-serif text-xl leading-snug">{question}</p>}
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
      {ownPartners.length > 0 && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-partner`}>Publicar como</Label>
          <select
            id={`${id}-partner`}
            value={partnerId}
            onChange={event => setPartnerId(event.target.value)}
            className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Tu nombre</option>
            {ownPartners.map(partner => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
          </select>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!title.trim() || !content.trim() || save.isPending}>
          {writing ? 'Guardar cambios' : 'Publicar'}
        </Button>
      </div>
    </form>
  );
};
