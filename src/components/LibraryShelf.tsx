import type { ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover, CoverProgress } from '@/components/BookCover';
import { BookMenu, type BookActions } from '@/components/library/BookMenu';
import { SaveBook } from '@/components/library/SaveBook';
import { UploadLabel } from '@/components/library/UploadLabel';
import { buttonVariants } from '@/components/ui/button';
import type { LibraryEntry, Shelf } from '@/hooks/useLibrary';
import { cn } from '@/lib/utils';
import { plural } from '@/utils/format';
import { canOpen, getTitle, type LibraryDocument } from '@/utils/library';

interface LibraryShelfProps {
  documents: LibraryDocument[];
  entries: Map<string, LibraryEntry> | undefined;
  shelves: Shelf[];
  currentUserId: number | undefined;
  isList: boolean;
  onOpen: (document: LibraryDocument) => void;
  getActions: (document: LibraryDocument) => BookActions;
}

const titleLink = 'rounded underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** The cover opens the book, and the title its details */
export const LibraryShelf = ({ documents, entries, shelves, currentUserId, isList, onOpen, getActions }: LibraryShelfProps) => (
  <ul className={isList ? 'surface divide-y divide-border p-2 sm:p-3' : 'grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-4'}>
    {documents.map(document => {
      const title = getTitle(document);
      const entry = entries?.get(document.id);
      const readers = document.collaborators?.length || 0;
      const isOwner = document.owner.id === currentUserId;
      const kind = document.is_bible ? 'Biblia' : document.file_type === 'epub' ? '' : document.file_type.toUpperCase();
      const details = [
        document.author || kind,
        !isOwner && `de ${document.owner.username}`,
        readers > 0 && `con ${plural(readers, 'persona', 'personas')}`,
      ].filter(Boolean).join(', ');
      // The button already says whether it's finished
      const percentage = !document.is_bible && entry && entry.status !== 'finished' ? entry.percentage : 0;
      const menu = isOwner && <BookMenu title={title} {...getActions(document)} />;
      const save = currentUserId !== undefined && (
        <SaveBook book={document} status={document.is_bible ? '' : entry?.status || ''} shelves={shelves} currentUserId={currentUserId} />
      );
      const open = (children: ReactNode, className: string) => canOpen(document) ? (
        <button
          type="button"
          aria-label={`Abrir ${title}`}
          onClick={() => onOpen(document)}
          className={cn('group block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background', className)}
        >
          {children}
        </button>
      ) : <div className={className}>{children}</div>;

      if (isList) {
        return (
          <li key={document.id} className="flex items-center gap-4 p-3">
            {open(<BookCover id={document.id} title="" url={document.cover_url} className="p-0" />, 'w-12 shrink-0 rounded-md')}
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-6">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium" title={title}><Link to={`/books/${document.id}`} className={titleLink}>{title}</Link></p>
                <p className="truncate text-sm text-muted-foreground">{details}</p>
              </div>
              <div className="mt-1.5 sm:mt-0 sm:w-28">{percentage > 0 && <Progress percentage={percentage} />}</div>
              <div className="mt-2 max-w-48 sm:mt-0 sm:w-36">{save}</div>
            </div>
            <div className="w-7">{menu}</div>
          </li>
        );
      }

      return (
        <li key={document.id} className="flex min-w-0 flex-col">
          {open(
            <span className={cn('relative block', canOpen(document) && 'transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none')}>
              <BookCover
                id={document.id}
                title={title}
                author={document.author}
                url={document.cover_url}
                className={cn('shadow-md', canOpen(document) && 'transition-shadow duration-200 group-hover:shadow-xl')}
              />
              <CoverProgress percentage={percentage} />
            </span>,
            'w-full rounded-xl'
          )}
          <div className="mt-3 flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-sm font-medium leading-snug" title={title}><Link to={`/books/${document.id}`} className={titleLink}>{title}</Link></p>
              {details && <p className="mt-0.5 truncate text-sm text-muted-foreground" title={details}>{details}</p>}
            </div>
            {menu}
          </div>
          <div className="mt-auto space-y-2 pt-2.5">
            {percentage > 0 && (
              <p className="flex items-center justify-between gap-2 text-sm">
                {canOpen(document) && (
                  <button
                    type="button"
                    aria-label={`Seguir leyendo ${title}`}
                    onClick={() => onOpen(document)}
                    className="rounded font-medium text-[#1f7a54] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-[#6fd3a8]"
                  >
                    Seguir leyendo
                  </button>
                )}
                <span className="text-xs text-muted-foreground">{percentage}%<span className="sr-only"> leído</span></span>
              </p>
            )}
            {save}
          </div>
        </li>
      );
    })}
  </ul>
);

const Progress = ({ percentage }: { percentage: number }) => (
  <div className="flex items-center gap-2 text-xs text-muted-foreground">
    <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
      <span className="block h-full rounded-full bg-foreground" style={{ width: `${percentage}%` }} />
    </span>
    <span>{percentage}%<span className="sr-only"> leído</span></span>
  </div>
);

interface UploadButtonProps {
  isUploading: boolean;
  onUpload: (file: File) => void;
}

export const UploadButton = ({ isUploading, onUpload }: UploadButtonProps) => (
  <UploadLabel isUploading={isUploading} onUpload={onUpload} className={cn(buttonVariants(), 'focus-within:ring-offset-2 focus-within:ring-offset-background')}>
    <Upload />
    {isUploading ? 'Subiendo…' : 'Subir un libro'}
  </UploadLabel>
);
