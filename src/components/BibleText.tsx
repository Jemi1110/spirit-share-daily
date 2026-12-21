import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Copy, GraduationCap, MessageCircle, Share2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { AudienceSelect } from '@/components/reader/AudienceSelect';
import { colorVar } from '@/components/reader/colors';
import { ShareQuoteDialog } from '@/components/ShareQuoteDialog';
import { Button } from '@/components/ui/button';
import type { Audience } from '@/hooks/useAudience';
import { HIGHLIGHT_CATEGORIES, type BibleHighlight, type NewBibleHighlight } from '@/hooks/useBibleHighlights';
import type { Group } from '@/hooks/useGroups';
import { usePaintHighlights } from '@/hooks/usePaintHighlights';
import { useTextSelection } from '@/hooks/useTextSelection';
import { cn } from '@/lib/utils';
import { getChapterContent } from '@/utils/highlightUtils';
import type { Quote } from '@/utils/quoteImage';

// The reader's tools look for the text by chapter number. Here there's only one chapter
const CHAPTER_NUMBER = 1;

export type NewPassageHighlight = Pick<NewBibleHighlight, 'text' | 'color' | 'category' | 'start_offset' | 'end_offset' | 'reference'>;

interface Piece {
  /** Empty for headings */
  verse: string | null;
  start: number;
  end: number;
  highlightIds: string[];
}

interface Passage {
  text: string;
  start: number;
  end: number;
  verses: string[];
}

/** Where each piece of text is, and which verse and highlights it belongs to */
const getPieces = (root: Element): Piece[] => {
  const pieces: Piece[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const highlightIds: string[] = [];
    for (let element = node.parentElement; element && element !== root; element = element.parentElement) {
      if (element.dataset.highlightId) highlightIds.push(element.dataset.highlightId);
    }
    const verse = node.parentElement?.closest<HTMLElement>('[data-verse]')?.dataset.verse ?? null;
    pieces.push({ verse, start: offset, end: offset + node.length, highlightIds });
    offset += node.length;
  }
  return pieces;
};

const toPassage = (root: Element, pieces: Piece[]): Passage | null => {
  if (pieces.length === 0) return null;
  const raw = (root.textContent || '').slice(pieces[0].start, pieces[pieces.length - 1].end);
  const text = raw.trim();
  if (!text) return null;
  const start = pieces[0].start + raw.length - raw.trimStart().length;
  const verses = [...new Set(pieces.map(piece => piece.verse).filter((verse): verse is string => !!verse))];
  return { text, start, end: start + text.length, verses };
};

/** The verses picked, split where they aren't next to each other or a heading is in between */
const getPickedPassages = (root: Element, picked: Set<string>) => {
  const runs: Piece[][] = [];
  let current: Piece[] | null = null;
  getPieces(root).forEach(piece => {
    if (piece.verse && picked.has(piece.verse)) {
      if (!current) runs.push(current = []);
      current.push(piece);
    } else if (piece.verse !== null || piece.end > piece.start) {
      current = null;
    }
  });
  return runs.map(run => toPassage(root, run)).filter((passage): passage is Passage => !!passage);
};

const getPiecesBetween = (root: Element, start: number, end: number) =>
  getPieces(root).filter(piece => piece.start < end && piece.end > start);

/** "1-3, 5" */
const formatVerses = (verses: string[], order: string[]) => {
  const sorted = [...new Set(verses)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const groups: string[][] = [];
  sorted.forEach(verse => {
    const last = groups[groups.length - 1];
    if (last && order.indexOf(verse) === order.indexOf(last[last.length - 1]) + 1) last.push(verse);
    else groups.push([verse]);
  });
  return groups.map(group => (group.length === 1 ? group[0] : `${group[0]}-${group[group.length - 1]}`)).join(', ');
};

interface BibleTextProps {
  html: string;
  /** "Génesis 1" */
  reference: string;
  versionName: string;
  /** The ones in this chapter the user can see: theirs and those shared with them */
  highlights: BibleHighlight[];
  currentUserId?: string;
  /** Who sees the new highlights. Without groups, there's no choice: nobody is logged in */
  audience: Audience;
  groups?: Group[];
  onAudienceChange: (audience: Audience) => void;
  /** Opens the notes of a highlight */
  onOpenNotes: (id: string) => void;
  /** A verse to show, from a link */
  linkedVerse?: string | null;
  onHighlight: (created: NewPassageHighlight[], replacedIds: string[]) => void;
  onRemove: (ids: string[]) => void;
  /** Opens the original Greek or Hebrew of a verse */
  onStudy?: (verse: string, text: string) => void;
}

/** The HTML is written once: highlights are painted inside it, so React must not write it again */
const ChapterHtml = memo(({ html }: { html: string }) => <div data-chapter-content dangerouslySetInnerHTML={{ __html: html }} />);
ChapterHtml.displayName = 'ChapterHtml';

/**
 * A chapter of the Bible. Tapping verses picks them, like in the Bible apps; selecting
 * words picks only those words. Either way, a bar at the bottom says what to do with them.
 */
export const BibleText = ({ html, reference, versionName, highlights, currentUserId, audience, groups, onAudienceChange, onOpenNotes, linkedVerse, onHighlight, onRemove, onStudy,
}: BibleTextProps) => {
  const textRef = useRef<HTMLDivElement>(null);
  const { selection, clearSelection } = useTextSelection(textRef);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sharing, setSharing] = useState<Quote | null>(null);

  const painted = useMemo(() => highlights.map(highlight => ({
    ...highlight,
    // Highlights from before the verse numbers left the text had them as "[3] "
    text: highlight.text.replace(/\[\d+\]\s*/g, ''),
    chapterNumber: CHAPTER_NUMBER,
    startOffset: highlight.start_offset,
    endOffset: highlight.end_offset,
  })), [highlights]);
  usePaintHighlights(textRef, painted, null, html);

  // Picking verses and selecting words are two ways of choosing: the last one wins
  useEffect(() => {
    if (selection) setPicked(new Set());
  }, [selection]);

  useEffect(() => {
    textRef.current?.querySelectorAll<HTMLElement>('[data-verse]').forEach(element => {
      const isPicked = picked.has(element.dataset.verse!);
      element.toggleAttribute('data-picked', isPicked);
      element.querySelector('.verse-number')?.setAttribute('aria-pressed', String(isPicked));
    });
  }, [picked, html]);

  useEffect(() => {
    if (!linkedVerse) return;
    const verse = textRef.current?.querySelector(`[data-verse="${CSS.escape(linkedVerse)}"]`);
    verse?.scrollIntoView({ block: 'center' });
    textRef.current?.querySelectorAll(`[data-verse="${CSS.escape(linkedVerse)}"]`)
      .forEach(element => element.setAttribute('data-linked', ''));
  }, [linkedVerse, html]);

  const content = textRef.current && getChapterContent(CHAPTER_NUMBER);
  const verseOrder = useMemo(() => {
    const { body } = new DOMParser().parseFromString(html, 'text/html');
    return [...new Set([...body.querySelectorAll<HTMLElement>('[data-verse]')].map(element => element.dataset.verse!))];
  }, [html]);

  const passages: Passage[] = !content ? [] : selection
    ? [toPassage(content, getPiecesBetween(content, selection.startOffset, selection.endOffset))].filter((passage): passage is Passage => !!passage)
    : getPickedPassages(content, picked);
  const isOpen = passages.length > 0;

  const verses = passages.flatMap(passage => passage.verses);
  const fullReference = verses.length > 0 ? `${reference}:${formatVerses(verses, verseOrder)}` : reference;
  const quote = passages.map(passage => passage.text).join(' … ');

  // Highlights touching what was chosen. Those inside it are replaced when highlighting again
  const allPieces = isOpen && content ? getPieces(content) : [];
  const touchedIds = [...new Set(allPieces
    .filter(piece => passages.some(passage => piece.start < passage.end && piece.end > passage.start))
    .flatMap(piece => piece.highlightIds))];
  const touched = highlights.filter(item => touchedIds.includes(item.id));
  const ownTouchedIds = touched.filter(item => String(item.user) === currentUserId).map(item => item.id);
  const insideIds = ownTouchedIds.filter(id => allPieces
    .filter(piece => piece.highlightIds.includes(id))
    .every(piece => passages.some(passage => piece.start >= passage.start && piece.end <= passage.end)));

  const close = () => {
    clearSelection();
    setPicked(new Set());
  };

  const highlight = (category: typeof HIGHLIGHT_CATEGORIES[number]) => {
    onHighlight(passages.map(passage => ({
      text: passage.text,
      start_offset: passage.start,
      end_offset: passage.end,
      color: category.color,
      category: category.id,
      reference: passage.verses.length > 0 ? `${reference}:${formatVerses(passage.verses, verseOrder)}` : reference,
    })), insideIds);
    close();
  };

  const shareText = `«${quote}»\n${fullReference} (${versionName})`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success('Copiado');
      close();
    } catch {
      toast.error('No se pudo copiar');
    }
  };
  const share = () => {
    setSharing({ text: quote, reference: fullReference, source: versionName });
    close();
  };
  const study = () => {
    const [verse] = [...verses].sort((a, b) => verseOrder.indexOf(a) - verseOrder.indexOf(b));
    const text = [...(textRef.current?.querySelectorAll(`[data-verse="${CSS.escape(verse)}"]`) || [])]
      .map(element => element.textContent).join('').replace(/\s+/g, ' ').trim();
    onStudy?.(verse, text);
    close();
  };

  const handleClick = (event: MouseEvent) => {
    if (!window.getSelection()?.isCollapsed) return;
    const verse = (event.target as Element).closest<HTMLElement>('[data-verse]')?.dataset.verse;
    if (!verse) return;
    setPicked(current => {
      const next = new Set(current);
      if (next.has(verse)) next.delete(verse);
      else next.add(verse);
      return next;
    });
  };

  return (
    <>
      <div ref={textRef} data-chapter={CHAPTER_NUMBER} className="bible-text" onClick={handleClick}>
        <ChapterHtml html={html} />
      </div>

      {isOpen && (
        <div
          role="dialog"
          aria-label={`Versículos elegidos: ${fullReference}`}
          onKeyDown={event => event.key === 'Escape' && close()}
          className="fixed inset-x-2 bottom-2 z-40 mx-auto max-w-xl rounded-3xl bg-popover p-3 text-popover-foreground shadow-2xl ring-1 ring-border sm:bottom-4"
        >
          <div className="flex items-center gap-2 pl-2">
            <p className="min-w-0 flex-1 truncate font-medium">{fullReference}</p>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Copiar" title="Copiar" onClick={copy}><Copy /></Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Compartir" title="Compartir" onClick={share}><Share2 /></Button>
            {onStudy && verses.length > 0 && (
              <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Estudiar en griego o hebreo" title="Estudiar en griego o hebreo" onClick={study}>
                <GraduationCap />
              </Button>
            )}
            {ownTouchedIds.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                aria-label="Quitar el subrayado"
                title="Quitar el subrayado"
                onClick={() => {
                  onRemove(ownTouchedIds);
                  close();
                }}
              >
                <Trash2 />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Cerrar" onClick={close}><X /></Button>
          </div>
          {touched.length > 0 && (
            <ul aria-label="Subrayados aquí" className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
              {touched.map(item => (
                <li key={item.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenNotes(item.id);
                      close();
                    }}
                    className="flex h-9 items-center gap-2 rounded-full bg-muted px-3 text-sm hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span aria-hidden className="h-3 w-3 rounded-full" style={{ backgroundColor: `hsl(${colorVar(item.color)})` }} />
                    <span className="font-medium">{String(item.user) === currentUserId ? 'Tú' : item.user_name}</span>
                    <MessageCircle aria-hidden className="h-3.5 w-3.5" />
                    {item.comments.length > 0 ? item.comments.length : 'Comentar'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div role="group" aria-label="Subrayar como" className="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-6">
            {HIGHLIGHT_CATEGORIES.map(category => (
              <button
                key={category.id}
                type="button"
                onClick={() => highlight(category)}
                className={cn(
                  'flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-xs hover:bg-muted',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                )}
              >
                <span aria-hidden className="h-7 w-7 rounded-full ring-1 ring-inset ring-black/10" style={{ backgroundColor: `hsl(${colorVar(category.color)})` }} />
                {category.name}
              </button>
            ))}
          </div>
          {groups && (
            <div className="mt-1 px-2">
              <AudienceSelect label="Lo ven" value={audience} groups={groups} onChange={onAudienceChange} />
            </div>
          )}
        </div>
      )}
      <ShareQuoteDialog quote={sharing} onClose={() => setSharing(null)} />
    </>
  );
};
