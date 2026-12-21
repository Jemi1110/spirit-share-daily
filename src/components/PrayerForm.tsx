import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePrayerMutations } from "@/hooks/usePrayers";

export const PrayerForm = ({ onClose }: { onClose: () => void }) => {
  const id = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const { create } = usePrayerMutations();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ title: title.trim(), description: description.trim() }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-title`}>¿Por qué quieres que oremos?</Label>
        <Input id={`${id}-title`} value={title} onChange={event => setTitle(event.target.value)} required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-description`}>Más detalles (opcional)</Label>
        <Textarea id={`${id}-description`} value={description} onChange={event => setDescription(event.target.value)} rows={4} />
      </div>
      <p className="text-sm text-muted-foreground">La verá toda la comunidad, con tu nombre.</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!title.trim() || create.isPending}>Compartir</Button>
      </div>
    </form>
  );
};
