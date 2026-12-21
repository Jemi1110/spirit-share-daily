import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** The code at the end of an invitation link, or the text itself if it's only the code */
const getCode = (text: string) => text.trim().match(/([\w-]+)\/?(?:[?#].*)?$/)?.[1];

export const JoinGroup = () => {
  const id = useId();
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const code = getCode(link);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (code) navigate(`/groups/invite/${code}`);
  };

  return (
    <form onSubmit={handleSubmit} className="surface space-y-3">
      <Label htmlFor={id} className="text-base">¿Te invitaron a un grupo?</Label>
      <Input id={id} value={link} onChange={event => setLink(event.target.value)} placeholder="Pega aquí el enlace" autoComplete="off" />
      <Button type="submit" variant="outline" className="w-full" disabled={!code}>Ver la invitación</Button>
    </form>
  );
};
