import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useBibleSearch, type BibleResult } from '@/hooks/useBible';
import { plural } from '@/utils/format';

interface BibleSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bibleId: string;
  versionName: string;
  onSelect: (result: BibleResult) => void;
}

export const BibleSearch = ({ open, onOpenChange, bibleId, versionName, onSelect }: BibleSearchProps) => {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const { data: results, isFetching, isError } = useBibleSearch(bibleId, query);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setQuery(text.trim());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(44rem,calc(100dvh-2rem))] max-w-2xl flex-col gap-4 overflow-hidden p-0">
        <div className="space-y-4 px-6 pt-6">
          <DialogTitle>Buscar en la Biblia</DialogTitle>
          <DialogDescription>Una palabra, una frase o una cita como «Juan 3:16», en la {versionName}.</DialogDescription>
          <form role="search" onSubmit={handleSubmit} className="flex gap-2">
            <Input type="search" aria-label="Buscar" placeholder="Por ejemplo: no temas" value={text} onChange={event => setText(event.target.value)} autoFocus />
            <Button type="submit" size="icon" className="shrink-0" aria-label="Buscar"><Search /></Button>
          </form>
        </div>
        <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto border-t border-border px-3 py-3">
          {isFetching && <p className="px-3 py-2 text-muted-foreground">Buscando…</p>}
          {isError && <p className="px-3 py-2">No se pudo buscar. Revisa tu conexión e inténtalo otra vez.</p>}
          {!isFetching && results && (
            <p className="px-3 pb-2 text-sm text-muted-foreground">
              {results.length === 0 ? 'No encontramos nada. Prueba con otras palabras.' : plural(results.length, 'resultado', 'resultados')}
            </p>
          )}
          <ul>
            {!isFetching && results?.map(result => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => onSelect(result)}
                  className="w-full rounded-2xl px-3 py-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="block text-sm font-medium">{result.reference}</span>
                  <span className="mt-1 line-clamp-3 block font-reading text-muted-foreground">{result.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
};
