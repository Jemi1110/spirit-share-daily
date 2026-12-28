import { useId, useState, type FormEvent } from "react";
import { GroupAudienceMenu } from "@/components/AudienceMenu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePrayerMutations } from "@/hooks/usePrayers";
import type { GroupAudience } from "@/utils/audience";

const explain = ({ visibility, group_name }: GroupAudience) => ({
  everyone: "La verá cualquier persona que entre a Strahan, aunque no tenga cuenta, con tu nombre.",
  friends: "Solo la verán tus amigos.",
  group: `Solo la verán las personas de ${group_name}.`,
  private: "Solo la verás tú, como en un diario de oración.",
})[visibility];

interface PrayerFormProps {
  onClose: () => void;
  /** Who it's for, unless they choose something else */
  audience?: GroupAudience;
}

export const PrayerForm = ({ onClose, audience: initialAudience }: PrayerFormProps) => {
  const id = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [audience, setAudience] = useState<GroupAudience>(initialAudience || { visibility: "friends", group: null, group_name: null });
  const { create } = usePrayerMutations();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const { visibility, group } = audience;
    create.mutate({ title: title.trim(), description: description.trim(), visibility, group }, { onSuccess: onClose });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-title`}>¿Por qué quieres que oremos?</Label>
        <Input id={`${id}-title`} value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-description`}>Más detalles (opcional)</Label>
        <Textarea id={`${id}-description`} value={description} onChange={event => setDescription(event.target.value)} rows={4} />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted py-2 pl-4 pr-2">
        <p aria-live="polite" className="min-w-0 break-words text-sm">{explain(audience)}</p>
        <div className="shrink-0"><GroupAudienceMenu value={audience} onChange={setAudience} /></div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!title.trim() || create.isPending}>{audience.visibility === "private" ? "Guardar" : "Compartir"}</Button>
      </div>
    </form>
  );
};

/** The form over the page, for a group */
export const PrayerDialog = ({ audience, onClose }: Required<PrayerFormProps>) => (
  <Dialog open onOpenChange={isOpen => !isOpen && onClose()}>
    <DialogContent aria-describedby={undefined}>
      <DialogHeader><DialogTitle>Pedir oración</DialogTitle></DialogHeader>
      <PrayerForm audience={audience} onClose={onClose} />
    </DialogContent>
  </Dialog>
);
