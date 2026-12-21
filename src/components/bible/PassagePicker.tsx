import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { BibleBook } from '@/hooks/useBible';
import { cn } from '@/lib/utils';
import { BIBLE_SECTIONS, simplifyName } from '@/utils/bibleCanon';

interface PassagePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  books: BibleBook[];
  currentChapterId: string;
  chaptersRead: string[];
  onSelect: (chapterId: string) => void;
}

/** Books in sections, as in a printed Bible, and the chapters of the chosen one in a grid */
export const PassagePicker = ({ open, onOpenChange, books, currentChapterId, chaptersRead, onSelect }: PassagePickerProps) => {
  const currentBookId = currentChapterId.split('.')[0];
  const [bookId, setBookId] = useState(currentBookId);
  // On a phone there's only room for one of the two lists
  const [isChoosingChapter, setIsChoosingChapter] = useState(true);
  const [filter, setFilter] = useState('');
  const currentRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setBookId(currentBookId);
    setIsChoosingChapter(true);
    setFilter('');
  }, [open, currentBookId]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => currentRef.current?.scrollIntoView({ block: 'center' }));
  }, [open, bookId]);

  const read = new Set(chaptersRead);
  const sections = [
    ...BIBLE_SECTIONS.map(section => ({
      name: section.name,
      books: section.books.map(({ id }) => books.find(book => book.id === id)).filter((book): book is BibleBook => !!book),
    })),
    // Books that aren't among the 66, like those of some uploaded Bibles
    { name: 'Otros libros', books: books.filter(book => !BIBLE_SECTIONS.some(section => section.books.some(({ id }) => id === book.id))) },
  ];
  const query = simplifyName(filter);
  const matches = (book: BibleBook) => !query || simplifyName(book.name).startsWith(query);
  const book = books.find(({ id }) => id === bookId) || books[0];

  const chooseBook = (id: string) => {
    setBookId(id);
    setIsChoosingChapter(true);
  };

  // "juan 3" goes straight to John 3
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const [, name = filter, number] = /^(.+?)\s*(\d+)$/.exec(filter.trim()) || [];
    const found = books.find(item => simplifyName(item.name).startsWith(simplifyName(name)));
    if (!found) return;
    const chapter = found.chapters.find(item => item.number === number);
    if (chapter) onSelect(chapter.id);
    else chooseBook(found.id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(44rem,calc(100dvh-2rem))] max-w-3xl flex-col gap-4 overflow-hidden p-0">
        <div className="space-y-4 px-6 pt-6">
          <DialogTitle>Ir a</DialogTitle>
          <DialogDescription className="sr-only">Elige un libro y un capítulo</DialogDescription>
          <form onSubmit={handleSubmit}>
            <Input
              type="search"
              aria-label="Buscar un libro"
              placeholder="Busca un libro, o escribe «Juan 3»"
              value={filter}
              onChange={event => {
                setFilter(event.target.value);
                setIsChoosingChapter(false);
              }}
            />
          </form>
        </div>

        <div className="grid min-h-0 flex-1 border-t border-border md:grid-cols-[15rem_1fr]">
          <nav aria-label="Libros" className={cn('min-h-0 overflow-y-auto px-3 py-3 md:block md:border-r md:border-border', isChoosingChapter && 'hidden')}>
            {sections.map(section => {
              const shown = section.books.filter(matches);
              if (shown.length === 0) return null;
              return (
                <section key={section.name} className="mb-3">
                  <h3 className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{section.name}</h3>
                  <ul>
                    {shown.map(item => {
                      const done = item.chapters.filter(chapter => read.has(chapter.id)).length;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            aria-current={item.id === book?.id || undefined}
                            onClick={() => chooseBook(item.id)}
                            className={cn(
                              'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-muted',
                              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                              item.id === book?.id && 'bg-muted font-medium'
                            )}
                          >
                            <span className="truncate">{item.name}</span>
                            {done > 0 && (
                              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                {done === item.chapters.length ? <Check className="h-4 w-4" aria-label="Leído" /> : `${done}/${item.chapters.length}`}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </nav>

          {book && (
            <section aria-label={`Capítulos de ${book.name}`} className={cn('min-h-0 overflow-y-auto px-6 py-4 md:block', !isChoosingChapter && 'hidden')}>
              <div className="mb-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsChoosingChapter(false)}
                  className="-ml-2 flex h-9 items-center gap-1 rounded-full px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Libros
                </button>
                <h3 className="font-serif text-3xl md:text-4xl">{book.name}</h3>
              </div>
              <ol className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
                {book.chapters.map(chapter => {
                  const isCurrent = chapter.id === currentChapterId;
                  const isRead = read.has(chapter.id);
                  return (
                    <li key={chapter.id}>
                      <button
                        ref={isCurrent ? currentRef : undefined}
                        type="button"
                        aria-current={isCurrent || undefined}
                        aria-label={`Capítulo ${chapter.number}${isRead ? ', leído' : ''}`}
                        onClick={() => onSelect(chapter.id)}
                        className={cn(
                          'flex aspect-square w-full items-center justify-center rounded-2xl text-sm tabular-nums transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover',
                          isCurrent ? 'bg-primary font-medium text-primary-foreground' : isRead ? 'bg-brand text-ink hover:brightness-95' : 'bg-muted hover:bg-accent'
                        )}
                      >
                        {chapter.number}
                      </button>
                    </li>
                  );
                })}
              </ol>
              {chaptersRead.length > 0 && (
                <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <span aria-hidden className="h-3 w-3 rounded-full bg-brand" />
                  Ya leídos
                </p>
              )}
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
