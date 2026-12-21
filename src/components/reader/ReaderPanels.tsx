import { useState, type ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { Check, Copy, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { BookDocument } from '@/hooks/useBook';
import type { Highlight } from '@/hooks/useBookHighlights';
import { FONT_SIZES, READER_FONTS, READER_THEMES, type ReaderSettings } from '@/hooks/useReaderSettings';
import { cn } from '@/lib/utils';
import type { SimpleChapter } from '@/services/simpleEpubReader';
import type { Group, Member } from '@/hooks/useGroups';
import { AudienceSelect } from './AudienceSelect';
import { getChapterTitle } from './chapterTitle';
import { colorVar } from './colors';

const WORDS_PER_MINUTE = 200;

const rowClass = 'w-full rounded-lg px-3 py-2.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

interface ChoiceProps<T extends string> {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}

const Choice = <T extends string>({ label, options, value, onChange }: ChoiceProps<T>) => (
  <div role="group" aria-label={label} className="flex gap-1 rounded-lg bg-muted p-1">
    {(Object.keys(options) as T[]).map(option => (
      <button
        key={option}
        type="button"
        aria-pressed={option === value}
        onClick={() => onChange(option)}
        className={cn(
          'h-9 flex-1 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          option === value && 'bg-background font-medium text-foreground shadow-sm'
        )}
      >
        {options[option]}
      </button>
    ))}
  </div>
);

interface IndexPanelProps {
  chapters: SimpleChapter[];
  currentChapter: number;
  isComplete: boolean;
  /** Undefined while the book is still loading */
  percent?: number;
  highlights: Highlight[];
  onSelect: (chapter: number) => void;
}

const formatMinutes = (minutes: number) =>
  (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`);

/** The chapters, what's already read and how much time is left */
export const IndexPanel = ({ chapters, currentChapter, isComplete, percent, highlights, onSelect }: IndexPanelProps) => {
  const currentRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: 'center' });
  }, []);

  const totalWords = chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0);
  const minutesLeft = Math.round((totalWords * (1 - (percent || 0) / 100)) / WORDS_PER_MINUTE);

  return (
    <div className="space-y-4">
      {isComplete && percent !== undefined && (
        <div className="rounded-2xl bg-muted p-4">
          <p className="flex items-baseline justify-between gap-4">
            <span className="text-2xl font-medium tracking-tight">{percent}%</span>
            <span className="text-sm text-muted-foreground">
              {percent >= 100 ? 'Terminado' : `Te quedan unos ${formatMinutes(Math.max(1, minutesLeft))}`}
            </span>
          </p>
          <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}
      <ol className="-mx-3">
        {chapters.map(chapter => {
          const isCurrent = chapter.order === currentChapter;
          const isRead = chapter.order < currentChapter;
          const notes = highlights.filter(highlight => highlight.chapterNumber === chapter.order).length;
          return (
            <li key={chapter.order}>
              <button
                ref={isCurrent ? currentRef : undefined}
                type="button"
                aria-current={isCurrent || undefined}
                onClick={() => onSelect(chapter.order)}
                className={cn(rowClass, 'flex items-center gap-3', isCurrent && 'bg-muted')}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums',
                    isRead ? 'bg-primary text-primary-foreground' : isCurrent ? 'ring-2 ring-primary' : 'ring-1 ring-border text-muted-foreground'
                  )}
                >
                  {isRead ? <Check className="h-3.5 w-3.5" /> : chapter.number}
                </span>
                <span className={cn('min-w-0 flex-1', isCurrent && 'font-semibold', isRead && 'text-muted-foreground')}>
                  {getChapterTitle(chapter)}
                  {isCurrent && <span className="sr-only"> (vas aquí)</span>}
                  {isRead && <span className="sr-only"> (leído)</span>}
                </span>
                <span className="shrink-0 text-right text-xs font-normal tabular-nums text-muted-foreground">
                  {notes > 0 && <span className="mr-2">{plural(notes, 'nota', 'notas')}</span>}
                  {Math.max(1, Math.round(chapter.wordCount / WORDS_PER_MINUTE))} min
                </span>
              </button>
            </li>
          );
        })}
        {!isComplete && <li className="px-3 py-2.5 text-sm text-muted-foreground">Cargando más capítulos…</li>}
      </ol>
    </div>
  );
};

interface SettingsProps {
  settings: ReaderSettings;
  onChange: (changes: Partial<ReaderSettings>) => void;
}

const NOTE_FILTERS = { all: 'De todos', mine: 'Mías', none: 'Ocultar' } as const;

interface NotesPanelProps extends SettingsProps {
  /** Already filtered by the settings */
  highlights: Highlight[];
  positions: Record<string, number>;
  chapters: SimpleChapter[];
  /** The user's groups that read this book */
  groups: Group[];
  audience: string;
  onChangeAudience: (audience: string) => void;
  onSelect: (highlight: Highlight) => void;
}

export const NotesPanel = ({
  highlights, positions, chapters, groups, audience, onChangeAudience, settings, onChange, onSelect,
}: NotesPanelProps) => {
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const found = highlights
    .filter(highlight => [highlight.text, highlight.userName, ...highlight.comments.map(c => c.content || '')]
      .some(text => text.toLowerCase().includes(query)))
    .sort((a, b) => a.chapterNumber - b.chapterNumber || (positions[a.id] ?? 0) - (positions[b.id] ?? 0));

  const chapterNumbers = [...new Set(found.map(highlight => highlight.chapterNumber))];
  const titleOf = (number: number) => {
    const chapter = chapters.find(({ order }) => order === number);
    return chapter ? getChapterTitle(chapter) : `Capítulo ${number}`;
  };

  let emptyMessage = 'Selecciona un texto del libro para subrayarlo o escribir una nota.';
  if (settings.notes === 'none') emptyMessage = 'Las notas están ocultas.';
  else if (query) emptyMessage = 'Ninguna nota coincide con la búsqueda.';

  return (
    <div className="space-y-4">
      <Choice label="Notas que se ven" options={NOTE_FILTERS} value={settings.notes} onChange={notes => onChange({ notes })} />
      <AudienceSelect label="Las nuevas las ven" value={audience} groups={groups} onChange={onChangeAudience} />
      {highlights.length > 0 && (
        <Input
          type="search"
          aria-label="Buscar en las notas"
          placeholder="Buscar en las notas"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      )}
      {found.length === 0 && <p className="text-sm text-muted-foreground">{emptyMessage}</p>}
      {chapterNumbers.map(number => (
        <section key={number}>
          <h3 className="mb-1 text-sm font-semibold">{titleOf(number)}</h3>
          <ul className="-mx-3">
            {found.filter(highlight => highlight.chapterNumber === number).map(highlight => (
              <li key={highlight.id}>
                <button type="button" onClick={() => onSelect(highlight)} className={cn(rowClass, 'text-sm')}>
                  <span
                    className="line-clamp-2 rounded px-1"
                    style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}
                  >
                    {highlight.text}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {highlight.userName}
                    {highlight.comments.length > 0 && ` · ${plural(highlight.comments.length, 'nota', 'notas')}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

interface ReadersPanelProps {
  document: BookDocument;
  groups: Group[];
  highlights: Highlight[];
  currentUserId: string | undefined;
}

export const ReadersPanel = ({ document, groups, highlights, currentUserId }: ReadersPanelProps) => {
  const people: Member[] = [document.owner, ...document.collaborators, ...groups.flatMap(group => group.members)];
  const readers = [...new Map(people.map(person => [person.id, person])).values()];
  const inviteLink = `${window.location.origin}/collaborative-reader/${document.id}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  };

  return (
    <div className="space-y-6">
      <ul className="space-y-3">
        {readers.map(reader => {
          const count = highlights.filter(highlight => highlight.userId === String(reader.id)).length;
          return (
            <li key={reader.id} className="flex items-center gap-3">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold uppercase">
                {reader.username.slice(0, 2)}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {reader.username}{String(reader.id) === currentUserId && ' (tú)'}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {reader.id === document.owner.id && 'Subió el libro · '}
                  {count === 0 ? 'Sin subrayados' : plural(count, 'subrayado', 'subrayados')}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Invitar a leer</h3>
        <p className="text-sm text-muted-foreground">Quien abra este enlace con su cuenta podrá leer el libro y ver las notas para todos los lectores.</p>
        <div className="flex gap-2">
          <Input readOnly aria-label="Enlace de invitación" value={inviteLink} onFocus={event => event.target.select()} />
          <Button onClick={copyLink}>
            <Copy className="mr-2 h-4 w-4" />
            Copiar
          </Button>
        </div>
      </div>
    </div>
  );
};

const Setting = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-2">
    <h3 className="text-sm font-medium">{label}</h3>
    {children}
  </div>
);

export const SettingsPanel = ({ settings, onChange }: SettingsProps) => {
  const sizeIndex = FONT_SIZES.indexOf(settings.fontSize);
  return (
    <div className="space-y-6">
      <Setting label="Fondo">
        <Choice label="Fondo" options={READER_THEMES} value={settings.theme} onChange={theme => onChange({ theme })} />
      </Setting>
      <Setting label="Letra">
        <Choice label="Letra" options={READER_FONTS} value={settings.font} onChange={font => onChange({ font })} />
      </Setting>
      <Setting label="Tamaño">
        <div className="flex items-center justify-between rounded-lg bg-muted p-1">
          <Button variant="ghost" size="icon" aria-label="Letra más pequeña" disabled={sizeIndex <= 0} onClick={() => onChange({ fontSize: FONT_SIZES[sizeIndex - 1] })}>
            <Minus className="h-4 w-4" />
          </Button>
          <span aria-live="polite" className="text-sm tabular-nums">{settings.fontSize} px</span>
          <Button variant="ghost" size="icon" aria-label="Letra más grande" disabled={sizeIndex === FONT_SIZES.length - 1} onClick={() => onChange({ fontSize: FONT_SIZES[sizeIndex + 1] })}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </Setting>
      <label className="flex items-center justify-between text-sm font-medium">
        Justificar el texto
        <Switch checked={settings.justify} onCheckedChange={justify => onChange({ justify })} />
      </label>
    </div>
  );
};
