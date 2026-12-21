import { useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Mic, Pencil, Send, Share2, Square, Trash2, X } from 'lucide-react';
import { ShareQuoteDialog } from '@/components/ShareQuoteDialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Comment, Highlight } from '@/hooks/useBookHighlights';
import type { Group } from '@/hooks/useGroups';
import { formatDuration, useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import type { Quote } from '@/utils/quoteImage';
import { AudienceSelect } from './AudienceSelect';
import { ColorPicker } from './ColorPicker';
import { colorVar, type HighlightColor } from './colors';

const QUICK_REACTIONS = ['🙏', '❤️', '🔥', '💡'];

const timeAgo = (date: string) => formatDistanceToNow(new Date(date), { addSuffix: true, locale: es });

interface HighlightThreadProps {
  highlight: Highlight;
  /** To share the highlight as an image */
  bookTitle?: string;
  currentUserId: string | undefined;
  /** The user's groups that read this book */
  groups: Group[];
  autoFocus: boolean;
  onClose: () => void;
  onChangeColor: (color: HighlightColor) => void;
  onChangeAudience: (audience: string) => void;
  onRemove: () => void;
  onAddComment: (text: string) => void;
  onAddVoiceNote: (audio: Blob) => void;
  onEditComment: (commentId: string, text: string) => void;
  onDeleteComment: (commentId: string) => void;
}

export const HighlightThread = ({
  highlight, bookTitle, currentUserId, groups, autoFocus, onClose, onChangeColor, onChangeAudience, onRemove, onAddComment,
  onAddVoiceNote, onEditComment, onDeleteComment,
}: HighlightThreadProps) => {
  const [draft, setDraft] = useState('');
  const [sharing, setSharing] = useState<Quote | null>(null);
  const recorder = useVoiceRecorder();
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const isOwn = highlight.userId === currentUserId;
  const noteCount = highlight.comments.length;
  // They wrote for the people who could see the highlight then
  const hasOtherAuthors = highlight.comments.some(comment => comment.userId !== highlight.userId);

  useEffect(() => {
    if (autoFocus) composerRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onAddComment(text);
    setDraft('');
  };

  const sendVoiceNote = () => {
    if (!recorder.audio) return;
    onAddVoiceNote(recorder.audio.blob);
    recorder.discard();
  };

  const handleRemove = () => {
    const notes = noteCount === 1 ? 'su nota' : `sus ${noteCount} notas`;
    if (noteCount > 0 && !window.confirm(`Se borrará el subrayado con ${notes}. ¿Continuar?`)) return;
    onRemove();
  };

  return (
    <div className="flex min-h-0 flex-col gap-4 p-4 text-sm">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-muted-foreground">
          <span className="font-semibold text-foreground">{isOwn ? 'Tú' : highlight.userName}</span>
          {' '}· {timeAgo(highlight.createdAt)}
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="-mt-2 h-9 w-9 shrink-0"
          aria-label="Compartir como imagen"
          title="Compartir como imagen"
          onClick={() => setSharing({ text: highlight.text, reference: bookTitle || 'Strahan', source: highlight.userName })}
        >
          <Share2 className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="-mr-2 -mt-2 h-9 w-9 shrink-0" aria-label="Cerrar" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <blockquote
        className="line-clamp-3 shrink-0 rounded px-2 py-1"
        style={{ backgroundColor: `hsl(${colorVar(highlight.color)} / 0.3)` }}
      >
        {highlight.text}
      </blockquote>

      {isOwn && (
        <div className="-ml-2 flex shrink-0 items-center justify-between">
          <ColorPicker value={highlight.color} onSelect={onChangeColor} labelPrefix="Cambiar a" />
          <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Borrar subrayado" title="Borrar subrayado" onClick={handleRemove}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      )}

      {isOwn ? (
        <AudienceSelect
          label="Lo ven"
          value={highlight.audience}
          groupName={highlight.groupName}
          groups={groups}
          onChange={onChangeAudience}
          disabled={hasOtherAuthors}
        />
      ) : (
        <p className="shrink-0 text-xs text-muted-foreground">
          {highlight.groupName ? `Lo ve el grupo ${highlight.groupName}` : 'Lo ven todos los lectores'}
        </p>
      )}

      {noteCount > 0 && (
        <ul className="min-h-0 space-y-4 overflow-y-auto">
          {highlight.comments.map(comment => (
            <NoteItem
              key={comment.id}
              comment={comment}
              isOwn={comment.userId === currentUserId}
              onEdit={text => onEditComment(comment.id, text)}
              onDelete={() => onDeleteComment(comment.id)}
            />
          ))}
        </ul>
      )}

      <ShareQuoteDialog quote={sharing} onClose={() => setSharing(null)} />

      {recorder.state !== 'idle' ? (
        <div className="shrink-0 space-y-3 rounded-2xl bg-muted p-3">
          {recorder.state === 'recording' ? (
            <div className="flex items-center gap-3">
              <span aria-hidden className="h-3 w-3 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" />
              <p role="status" className="flex-1 font-medium tabular-nums">Grabando {formatDuration(recorder.seconds)}</p>
              <Button size="sm" onClick={recorder.stop}><Square className="mr-2 h-3.5 w-3.5" />Detener</Button>
            </div>
          ) : (
            <>
              <audio controls src={recorder.audio?.url} className="h-10 w-full" aria-label="Tu nota de voz" />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={recorder.discard}>Descartar</Button>
                <Button size="sm" onClick={sendVoiceNote}><Send className="mr-2 h-4 w-4" />Enviar</Button>
              </div>
            </>
          )}
        </div>
      ) : (
      <div className="shrink-0 space-y-2">
        <Textarea
          ref={composerRef}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send();
          }}
          aria-label="Escribe una nota"
          placeholder="Escribe una nota…"
          className="min-h-[72px] resize-none text-base lg:text-sm"
        />
        <div className="flex items-center justify-between">
          <div className="-ml-1 flex">
            {QUICK_REACTIONS.map(emoji => (
              <button
                key={emoji}
                type="button"
                aria-label={`Reaccionar con ${emoji}`}
                onClick={() => onAddComment(emoji)}
                className="h-9 w-9 rounded-lg text-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {emoji}
              </button>
            ))}
            {recorder.isSupported && (
              <button
                type="button"
                aria-label="Grabar una nota de voz"
                title="Grabar una nota de voz"
                onClick={recorder.start}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button size="sm" onClick={send} disabled={!draft.trim()}>
            <Send className="mr-2 h-4 w-4" />
            Enviar
          </Button>
        </div>
      </div>
      )}
    </div>
  );
};

interface NoteItemProps {
  comment: Comment;
  isOwn: boolean;
  onEdit: (text: string) => void;
  onDelete: () => void;
}

const NoteItem = ({ comment, isOwn, onEdit, onDelete }: NoteItemProps) => {
  const [editedText, setEditedText] = useState<string | null>(null);

  if (editedText !== null) {
    return (
      <li className="space-y-2">
        <Textarea
          autoFocus
          aria-label="Editar nota"
          value={editedText}
          onChange={event => setEditedText(event.target.value)}
          className="min-h-[72px] resize-none text-base lg:text-sm"
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditedText(null)}>Cancelar</Button>
          <Button
            size="sm"
            disabled={!editedText.trim()}
            onClick={() => {
              onEdit(editedText.trim());
              setEditedText(null);
            }}
          >
            Guardar
          </Button>
        </div>
      </li>
    );
  }

  // The server gives the note its final id: until then it can't be changed
  const canChange = isOwn && !comment.isPending;
  return (
    <li>
      <div className="flex min-h-8 items-center gap-1 text-muted-foreground">
        <p className="min-w-0 flex-1">
          <span className="font-semibold text-foreground">{isOwn ? 'Tú' : comment.userName}</span>
          {' '}· {timeAgo(comment.timestamp)}
        </p>
        {canChange && comment.type === 'text' && (
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar nota" title="Editar nota" onClick={() => setEditedText(comment.content || '')}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        )}
        {canChange && (
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Borrar nota" title="Borrar nota" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      {comment.type === 'emoji' && <p className="text-2xl">{comment.emoji}</p>}
      {comment.type === 'audio' && (
        <audio controls preload="none" src={comment.audioUrl} className="mt-1 h-10 w-full" aria-label={`Nota de voz de ${isOwn ? 'ti' : comment.userName}`} />
      )}
      {comment.type !== 'emoji' && comment.content && (
        <p className="whitespace-pre-wrap break-words leading-relaxed">{comment.content}</p>
      )}
    </li>
  );
};
