import { useState } from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { BibleVersion } from '@/hooks/useBible';
import { cn } from '@/lib/utils';
import { simplifyName } from '@/utils/bibleCanon';

interface VersionPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versions: BibleVersion[];
  currentId: string;
  onSelect: (id: string) => void;
}

export const VersionPicker = ({ open, onOpenChange, versions, currentId, onSelect }: VersionPickerProps) => {
  const [filter, setFilter] = useState('');
  const query = simplifyName(filter);
  const shown = versions.filter(version => !query || simplifyName(`${version.name}${version.abbreviation}${version.language}`).includes(query));
  const languages = [...new Set(shown.map(version => version.language))];

  return (
    <Dialog open={open} onOpenChange={isOpen => { onOpenChange(isOpen); setFilter(''); }}>
      <DialogContent className="flex h-[min(40rem,calc(100dvh-2rem))] flex-col gap-4 overflow-hidden p-0">
        <div className="space-y-4 px-6 pt-6">
          <DialogTitle>Versión</DialogTitle>
          <DialogDescription className="sr-only">Elige con qué traducción leer</DialogDescription>
          <Input type="search" aria-label="Buscar una versión" placeholder="Busca por nombre o idioma" value={filter} onChange={event => setFilter(event.target.value)} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-border px-3 py-3">
          {shown.length === 0 && <p className="px-3 py-2 text-muted-foreground">Ninguna versión coincide.</p>}
          {languages.map(language => (
            <section key={language} className="mb-3">
              <h3 className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{language}</h3>
              <ul>
                {shown.filter(version => version.language === language).map(version => (
                  <li key={version.id}>
                    <button
                      type="button"
                      aria-current={version.id === currentId || undefined}
                      onClick={() => onSelect(version.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-muted',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{version.name}</span>
                        {version.abbreviation && <span className="block text-xs text-muted-foreground">{version.abbreviation}</span>}
                      </span>
                      {version.id === currentId && <Check className="h-4 w-4 shrink-0" aria-label="Actual" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="px-3 py-3 text-sm">
            <Link to="/credits" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">Derechos de cada versión</Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};
