import type { ChangeEvent } from 'react';
import { Share2, Trash2, Upload } from 'lucide-react';
import { BookCover } from '@/components/BookCover';
import { EmptyState } from '@/components/EmptyState';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { plural } from '@/utils/format';

const READABLE_TYPES = ['epub', 'pdf'];

export interface LibraryDocument {
  id: string;
  name: string;
  file_type: string;
  file_size_mb: number;
  is_bible: boolean;
  owner: { id: number; username: string };
  collaborators?: unknown[];
}

interface LibraryShelfProps {
  documents: LibraryDocument[];
  currentUserId: number | undefined;
  onOpen: (document: LibraryDocument) => void;
  onShare: (document: LibraryDocument) => void;
  onDelete: (document: LibraryDocument) => void;
}

export const LibraryShelf = ({ documents, currentUserId, onOpen, onShare, onDelete }: LibraryShelfProps) => {
  if (documents.length === 0) {
    return (
      <EmptyState title="Tu biblioteca está vacía">
        Sube un libro en EPUB para leerlo y subrayarlo, o una Biblia en XML o JSON. También se aceptan PDF y TXT.
      </EmptyState>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
      {documents.map(document => {
        const name = document.name.replace(/\.(epub|pdf|txt|json|xml)$/i, '');
        const canOpen = document.is_bible || READABLE_TYPES.includes(document.file_type);
        const cover = (
          <BookCover
            id={document.id}
            title={name}
            className={cn(canOpen && 'transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transform-none')}
          />
        );
        const readers = document.collaborators?.length || 0;

        return (
          <li key={document.id} className="min-w-0">
            {canOpen ? (
              <button
                type="button"
                aria-label={`Abrir ${name}`}
                onClick={() => onOpen(document)}
                className="group block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
              >
                {cover}
              </button>
            ) : cover}
            <p className="mt-3 truncate text-sm font-medium" title={name}>{name}</p>
            <p className="truncate text-sm text-muted-foreground">
              {[
                document.is_bible ? 'Biblia' : document.file_type.toUpperCase(),
                document.owner.id !== currentUserId && `de ${document.owner.username}`,
                readers > 0 && `con ${plural(readers, 'persona', 'personas')}`,
              ].filter(Boolean).join(', ')}
            </p>
            {document.owner.id === currentUserId && (
              <div className="-ml-2.5 mt-1 flex">
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Compartir ${name}`} title="Compartir" onClick={() => onShare(document)}>
                  <Share2 />
                </Button>
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Eliminar ${name}`} title="Eliminar" onClick={() => onDelete(document)}>
                  <Trash2 />
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};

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
