import type { ChangeEvent, ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { BookCover } from '@/components/BookCover';
import { BookMenu, type BookActions } from '@/components/library/BookMenu';
import { SaveBook } from '@/components/library/SaveBook';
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
      const progress = !document.is_bible && entry && entry.percentage > 0 && entry.status !== 'finished'
        ? <Progress percentage={entry.percentage} />
        : null;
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
                <p className="truncate font-medium" title={title}>{title}</p>
                <p className="truncate text-sm text-muted-foreground">{details}</p>
              </div>
              <div className="mt-1.5 sm:mt-0 sm:w-28">{progress}</div>
              <div className="mt-2 max-w-48 sm:mt-0 sm:w-36">{save}</div>
            </div>
            <div className="w-7">{menu}</div>
          </li>
        );
      }

      return (
        <li key={document.id} className="flex min-w-0 flex-col">
          {open(
            <BookCover
              id={document.id}
              title={title}
              url={document.cover_url}
              className={cn('shadow-md', canOpen(document) && 'transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 group-hover:shadow-xl motion-reduce:transform-none')}
            />,
            'w-full rounded-xl'
          )}
          <div className="mt-3 flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-sm font-medium leading-snug" title={title}>{title}</p>
              {details && <p className="mt-0.5 truncate text-sm text-muted-foreground" title={details}>{details}</p>}
            </div>
            {menu}
          </div>
          <div className="mt-auto space-y-2.5 pt-2.5">
            {progress}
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
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
}

export const UploadButton = ({ isUploading, onUpload }: UploadButtonProps) => (
  <label
    className={cn(
      buttonVariants(),
      'cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
      isUploading && 'pointer-events-none opacity-50'
    )}
  >
    <Upload />
    {isUploading ? 'Subiendo…' : 'Subir un libro'}
    <input type="file" accept=".pdf,.epub,.txt,.json,.xml" onChange={onUpload} disabled={isUploading} className="sr-only" />
  </label>
);
