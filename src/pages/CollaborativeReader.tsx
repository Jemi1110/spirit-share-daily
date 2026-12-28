import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BookPlan } from '@/components/BookPlan';
import { BookChapter } from '@/components/reader/BookChapter';
import { HighlightThread } from '@/components/reader/HighlightThread';
import { NoteMarkers } from '@/components/reader/NoteMarkers';
import { ReaderNav, type ReaderPanel } from '@/components/reader/ReaderNav';
import { IndexPanel, NotesPanel, ReadersPanel, SettingsPanel } from '@/components/reader/ReaderPanels';
import { SelectionMenu } from '@/components/reader/SelectionMenu';
import { getChapterTitle } from '@/components/reader/chapterTitle';
import type { HighlightColor } from '@/components/reader/colors';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAudience } from '@/hooks/useAudience';
import { useBook } from '@/hooks/useBook';
import { useBookmarks } from '@/hooks/useBookmarks';
import { parseCommentText, useBookHighlights, type Highlight } from '@/hooks/useBookHighlights';
import { useGroups } from '@/hooks/useGroups';
import { useHighlightPositions } from '@/hooks/useHighlightPositions';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { usePaintHighlights } from '@/hooks/usePaintHighlights';
import { usePlans } from '@/hooks/usePlans';
import { useReaderSettings } from '@/hooks/useReaderSettings';
import { useReadingPosition } from '@/hooks/useReadingPosition';
import { useTrackReadingTime } from '@/hooks/useReadingTime';
import { useTextSelection } from '@/hooks/useTextSelection';
import { cn } from '@/lib/utils';
import { getToken, userAPI } from '@/services/api';
import { getTodayTarget } from '@/utils/readingPlan';

const PANEL_TITLES: Record<ReaderPanel, string> = {
  index: 'Índice',
  notes: 'Notas y subrayados',
  readers: 'Lectores',
  settings: 'Texto',
};

const LOAD_PROBLEMS = {
  'not-found': 'No encontramos este libro. Puede que el enlace esté incompleto o que lo hayan borrado.',
  unsupported: 'Este lector solo abre libros EPUB.',
  error: 'No se pudo abrir el libro. Revisa tu conexión e inténtalo otra vez.',
};

/** The place in a link to a bookmark */
const parseBookmark = (params: URLSearchParams) => {
  const chapter = Number(params.get('capitulo') || NaN);
  const position = Number(params.get('posicion') || 0);
  if (!Number.isInteger(chapter) || !(position >= 0 && position <= 1000)) return null;
  return { chapter, position };
};

const newId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

const CollaborativeReader = () => {
  const { documentId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookmark] = useState(() => parseBookmark(searchParams));
  const linkedNoteId = searchParams.get('nota');
  const isDesktop = useIsDesktop();
  const bookRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const [openPanel, setOpenPanel] = useState<ReaderPanel | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isWriting, setIsWriting] = useState(false);

  const book = useBook(documentId);
  const { chapters, totalChapters, sameChapter, isComplete } = book;
  const { settings, changeSettings } = useReaderSettings();
  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => userAPI.getProfile() as Promise<{ id: number; username: string }>,
    enabled: !!getToken(),
  });
  const currentUserId = profile && String(profile.id);
  const { data: groups } = useGroups();
  const bookGroups = useMemo(
    () => groups?.filter(group => group.books.some(({ id }) => id === documentId)),
    [groups, documentId]
  );
  const { audience, setAudience } = useAudience(documentId, bookGroups);

  const {
    highlights: savedHighlights, create, changeColor, changeAudience, remove, addComment, addVoiceNote, editComment, deleteComment, checkLogin,
  } = useBookHighlights(documentId, book.document?.name);
  // Notes made when the same text appeared more than once in the book
  const highlights = useMemo(() => savedHighlights.map(highlight => (
    highlight.chapterNumber in sameChapter
      ? { ...highlight, chapterNumber: sameChapter[highlight.chapterNumber] }
      : highlight
  )), [savedHighlights, sameChapter]);
  const visibleHighlights = useMemo(() => highlights.filter(highlight => (
    settings.notes === 'all' || (settings.notes === 'mine' && highlight.userId === currentUserId)
  )), [highlights, settings.notes, currentUserId]);
  const activeHighlight = visibleHighlights.find(highlight => highlight.id === activeId);

  const { currentChapter, percent, goToChapter, getPlace } = useReadingPosition({
    documentId,
    chapters,
    sameChapter,
    isComplete,
    layoutKey: `${settings.font}-${settings.fontSize}-${settings.justify}`,
    isVisiting: !!linkedNoteId,
    bookmark,
  });
  // Reloading the page goes to where they were reading, not back to the bookmark
  useEffect(() => {
    if (bookmark) setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only when the book opens
  }, []);
  const bookmarks = useBookmarks();
  const saveBookmark = () => {
    if (!documentId || bookmarks.create.isPending) return;
    if (!getToken()) {
      toast.error('Inicia sesión para guardar marcadores');
      return;
    }
    const { chapter: order, position, text } = getPlace();
    const chapter = chapters.find(item => item.order === order);
    bookmarks.create.mutate({
      document: documentId,
      chapter_number: order,
      position,
      label: (chapter ? getChapterTitle(chapter) : `Capítulo ${order}`).slice(0, 300),
      text,
    }, {
      onSuccess: ({ id }) => toast.success('Marcador guardado', {
        description: 'Está en tu biblioteca, en «Marcadores».',
        action: { label: 'Deshacer', onClick: () => bookmarks.remove.mutate(id) },
      }),
    });
  };
  useTrackReadingTime(book.status === 'ready');
  const { data: plans } = usePlans();
  const bookPlans = plans?.filter(plan => plan.document === documentId) || [];
  // The reader's own plan goes before the ones of their groups
  const mainPlan = bookPlans.find(plan => !plan.group) || bookPlans[0];
  usePaintHighlights(bookRef, visibleHighlights, activeId, chapters);
  const positions = useHighlightPositions(bookRef, visibleHighlights, chapters.length);
  const { selection, clearSelection } = useTextSelection(bookRef);

  const openThread = useCallback((highlightId: string) => {
    setIsWriting(false);
    setActiveId(highlightId);
  }, []);
  const closeThread = useCallback(() => setActiveId(null), []);

  // A link to a note opens it, as soon as its chapter has loaded
  const [openedNoteId, setOpenedNoteId] = useState<string | null>(null);
  useEffect(() => {
    if (linkedNoteId) changeSettings({ notes: 'all' });
  }, [changeSettings, linkedNoteId]);
  useEffect(() => {
    if (!linkedNoteId || openedNoteId === linkedNoteId || !(linkedNoteId in positions)) return;
    bookRef.current?.querySelector(`[data-highlight-id="${CSS.escape(linkedNoteId)}"]`)?.scrollIntoView({ block: 'center' });
    setOpenedNoteId(linkedNoteId);
    openThread(linkedNoteId);
  }, [linkedNoteId, openedNoteId, openThread, positions]);

  // Near the bottom of the window, the card would be cut off when it opens or gets a note
  const noteCount = activeHighlight?.comments.length;
  const hasThreadPosition = !!activeHighlight && activeHighlight.id in positions;
  useEffect(() => {
    if (hasThreadPosition) threadRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeId, hasThreadPosition, noteCount]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Escape inside a panel only closes the panel
      if (event.key !== 'Escape' || openPanel) return;
      clearSelection();
      closeThread();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [clearSelection, closeThread, openPanel]);

  const highlightSelection = (color: HighlightColor, withNote: boolean) => {
    if (!selection || !checkLogin() || !profile) return;
    const { chapterNumber, text, startOffset, endOffset } = selection;
    const id = `highlight_${newId()}`;
    create({
      id, chapterNumber, text, startOffset, endOffset, color, audience,
      userId: String(profile.id),
      userName: profile.username,
      comments: [],
      createdAt: new Date().toISOString(),
    });
    if (settings.notes === 'none') changeSettings({ notes: 'all' });
    clearSelection();
    setIsWriting(withNote);
    setActiveId(withNote ? id : null);
  };

  const addNote = (highlight: Highlight, text: string) => {
    if (!checkLogin() || !profile) return;
    addComment({
      id: `comment_${newId()}`,
      isPending: true,
      highlightId: highlight.id,
      chapterNumber: highlight.chapterNumber,
      userId: String(profile.id),
      userName: profile.username,
      timestamp: new Date().toISOString(),
      reactions: [],
      ...parseCommentText(text),
    });
  };

  const addVoice = (highlight: Highlight, audio: Blob) => {
    if (!checkLogin() || !profile) return;
    addVoiceNote({
      id: `comment_${newId()}`,
      isPending: true,
      highlightId: highlight.id,
      chapterNumber: highlight.chapterNumber,
      userId: String(profile.id),
      userName: profile.username,
      timestamp: new Date().toISOString(),
      reactions: [],
      type: 'audio',
      audioUrl: URL.createObjectURL(audio),
      audio,
    });
  };

  const handleBookClick = (event: MouseEvent) => {
    if (!window.getSelection()?.isCollapsed) return;
    const mark = (event.target as Element).closest<HTMLElement>('[data-highlight-id]');
    if (mark) openThread(mark.dataset.highlightId!);
    else closeThread();
  };

  const goToHighlight = (highlight: Highlight) => {
    setOpenPanel(null);
    const mark = bookRef.current?.querySelector(`[data-highlight-id="${CSS.escape(highlight.id)}"]`);
    if (!mark) {
      toast.error(isComplete ? 'Ese texto ya no está en el libro' : 'Ese capítulo todavía se está cargando');
      return;
    }
    mark.scrollIntoView({ block: 'center' });
    openThread(highlight.id);
  };

  if (book.status === 'loading') {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        Abriendo el libro…
      </div>
    );
  }

  if (book.status !== 'ready' || !book.document) {
    const status = book.status === 'ready' ? 'error' : book.status;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-6 text-center text-foreground">
        <p className="max-w-sm">{LOAD_PROBLEMS[status]}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {status === 'unsupported' && book.document && (
            <Button asChild><a href={book.document.file} target="_blank" rel="noreferrer">Abrir el archivo</a></Button>
          )}
          {status === 'error' && <Button onClick={() => window.location.reload()}>Intentar otra vez</Button>}
          <Button variant="outline" asChild><Link to="/bible">Volver a la biblioteca</Link></Button>
        </div>
      </div>
    );
  }

  const thread = activeHighlight && (
    <HighlightThread
      key={activeHighlight.id}
      highlight={activeHighlight}
      bookTitle={book.document?.name}
      currentUserId={currentUserId}
      groups={bookGroups || []}
      autoFocus={isWriting}
      onClose={closeThread}
      onChangeColor={color => changeColor({ highlightId: activeHighlight.id, color })}
      onChangeAudience={value => changeAudience({ highlightId: activeHighlight.id, audience: value })}
      onRemove={() => {
        closeThread();
        remove(activeHighlight.id);
      }}
      onAddComment={text => addNote(activeHighlight, text)}
      onAddVoiceNote={audio => addVoice(activeHighlight, audio)}
      onEditComment={(commentId, content) => editComment({ commentId, content })}
      onDeleteComment={commentId => deleteComment(commentId)}
    />
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ReaderNav
        openPanel={openPanel}
        onOpenPanel={setOpenPanel}
        onBookmark={saveBookmark}
        chapter={chapters.find(({ order }) => order === currentChapter)?.number ?? 1}
        totalChapters={totalChapters}
        percent={percent}
        todayTarget={mainPlan && getTodayTarget(mainPlan)}
      />

      <main className="pb-40 pt-10 lg:pl-[4.5rem] lg:pt-16">
        <div className="mx-auto grid max-w-[42rem] lg:max-w-[62rem] lg:grid-cols-[minmax(0,1fr)_19rem]">
          <header className="px-5 pb-12 lg:px-12">
            <h1 className="text-balance text-2xl font-bold lg:text-3xl">{book.document.name}</h1>
            {book.author && <p className="mt-2 text-muted-foreground">{book.author}</p>}
          </header>

          <div className="relative min-w-0 lg:col-start-1">
            <div
              ref={bookRef}
              onClick={handleBookClick}
              className={cn(
                'reader-text pl-5 pr-11 lg:px-12',
                settings.font === 'classic' ? 'font-reading' : 'font-sans',
                settings.justify && 'text-justify'
              )}
              style={{ fontSize: settings.fontSize }}
            >
              {chapters.map(chapter => <BookChapter key={chapter.order} chapter={chapter} />)}
            </div>

            <NoteMarkers highlights={visibleHighlights} positions={positions} activeId={activeId} onOpen={openThread} />

            {isDesktop && thread && hasThreadPosition && (
              <div
                ref={threadRef}
                role="region"
                aria-label="Notas del subrayado"
                className="absolute left-full z-10 flex max-h-[75vh] w-[18rem] scroll-mb-12 scroll-mt-4 flex-col rounded-xl border border-border bg-popover shadow-lg"
                style={{ top: positions[activeHighlight.id] }}
              >
                {thread}
              </div>
            )}
          </div>
        </div>
      </main>

      {selection && (
        <SelectionMenu
          selection={selection}
          onHighlight={color => highlightSelection(color, false)}
          onAddNote={() => highlightSelection('yellow', true)}
        />
      )}

      {!isDesktop && thread && (
        <div
          role="region"
          aria-label="Notas del subrayado"
          className="fixed inset-x-0 bottom-0 z-40 flex max-h-[70vh] flex-col rounded-t-2xl border-t border-border bg-popover pb-[env(safe-area-inset-bottom)] shadow-2xl"
        >
          {thread}
        </div>
      )}

      <Sheet open={openPanel !== null} onOpenChange={isOpen => !isOpen && setOpenPanel(null)}>
        <SheetContent
          side={isDesktop ? 'left' : 'bottom'}
          // Light, to see the book change while choosing the theme and the font
          overlayClassName="bg-black/20"
          className="flex max-h-[85vh] flex-col rounded-t-2xl lg:max-h-none lg:rounded-none"
        >
          {openPanel && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle>{PANEL_TITLES[openPanel]}</SheetTitle>
                <SheetDescription className="sr-only">{book.document.name}</SheetDescription>
              </SheetHeader>
              <div className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-1">
                {openPanel === 'index' && getToken() && percent !== undefined && (
                  <div className="mb-4">
                    <BookPlan documentId={book.document.id} canEdit percent={percent} />
                  </div>
                )}
                {openPanel === 'index' && (
                  <IndexPanel
                    chapters={chapters}
                    currentChapter={currentChapter}
                    isComplete={isComplete}
                    percent={percent}
                    highlights={visibleHighlights}
                    onSelect={chapter => {
                      setOpenPanel(null);
                      closeThread();
                      goToChapter(chapter);
                    }}
                  />
                )}
                {openPanel === 'notes' && (
                  <NotesPanel
                    highlights={visibleHighlights}
                    positions={positions}
                    chapters={chapters}
                    groups={bookGroups || []}
                    audience={audience}
                    onChangeAudience={setAudience}
                    settings={settings}
                    onChange={changeSettings}
                    onSelect={goToHighlight}
                  />
                )}
                {openPanel === 'readers' && (
                  <ReadersPanel
                    document={book.document}
                    groups={bookGroups || []}
                    highlights={highlights}
                    currentUserId={currentUserId}
                  />
                )}
                {openPanel === 'settings' && <SettingsPanel settings={settings} onChange={changeSettings} />}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default CollaborativeReader;
