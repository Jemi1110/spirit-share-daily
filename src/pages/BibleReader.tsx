import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, GraduationCap, Search, Type } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { BibleSearch } from '@/components/bible/BibleSearch';
import { PassagePicker } from '@/components/bible/PassagePicker';
import { VersionPicker } from '@/components/bible/VersionPicker';
import { BibleText, type NewPassageHighlight } from '@/components/BibleText';
import { StudySheet, type StudyTab } from '@/components/bible/StudySheet';
import { HighlightThread } from '@/components/reader/HighlightThread';
import { SettingsPanel } from '@/components/reader/ReaderPanels';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  getBiblePosition, getPassagePath, saveBiblePosition, useAvailableBibleId, useBibleBooks, useBibleChapter, useBibleVersions,
  useChaptersRead, usePrefetchChapter,
} from '@/hooks/useBible';
import type { Audience } from '@/hooks/useAudience';
import { toThreadHighlight, toVisibility, useBibleChapterHighlights, useBibleHighlights } from '@/hooks/useBibleHighlights';
import { useBiblePlans } from '@/hooks/useBiblePlans';
import { useBookmarks } from '@/hooks/useBookmarks';
import { useGroups } from '@/hooks/useGroups';
import { useProfile } from '@/hooks/useProfile';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useReaderSettings } from '@/hooks/useReaderSettings';
import { useTrackReadingTime } from '@/hooks/useReadingTime';
import { cn } from '@/lib/utils';
import { getToken } from '@/services/api';

type Panel = 'passage' | 'version' | 'search' | 'settings';

const AUDIENCE_KEY = 'bible-audience';

const toolClass = 'h-10 rounded-full px-3 text-[15px] font-medium';

/** Opens the Bible where it was left */
export const BibleStart = () => {
  const { bibleId, chapterId } = getBiblePosition();
  return <Navigate to={getPassagePath(bibleId, chapterId)} replace />;
};

const BibleReader = () => {
  const { bibleId = '', chapterId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [studyTab, setStudyTab] = useState<StudyTab | null>(null);
  // The highlight whose notes are open. A link can open one
  const [activeId, setActiveId] = useState<string | null>(searchParams.get('nota'));
  const [chosenAudience, setChosenAudience] = useState<Audience>(() => localStorage.getItem(AUDIENCE_KEY) || 'private');
  const [studyVerse, setStudyVerse] = useState<{ number: string; text: string } | null>(null);
  const { settings, changeSettings } = useReaderSettings();

  const { versions } = useBibleVersions();
  const availableBibleId = useAvailableBibleId(bibleId);
  const books = useBibleBooks(bibleId);
  const chapter = useBibleChapter(bibleId, chapterId);
  const prefetch = usePrefetchChapter();
  const bibleHighlights = useBibleHighlights();
  const shared = useBibleChapterHighlights(bibleId, chapterId);
  const { data: groups } = useGroups();
  const { data: profile } = useProfile();
  const currentUserId = getToken() && profile ? String(profile.id) : undefined;
  // After leaving a group, never share with more people than intended
  const audience = chosenAudience === 'everyone' || chosenAudience === 'private' || groups?.some(group => group.id === chosenAudience)
    ? chosenAudience
    : 'private';
  const activeHighlight = shared.highlights.find(item => item.id === activeId);
  const { chaptersRead, setRead } = useChaptersRead();
  const { data: biblePlans } = useBiblePlans();
  const bookmarks = useBookmarks();
  const bookmark = bookmarks.bookmarks?.find(item => !item.document && item.chapter_id === chapterId);
  useTrackReadingTime(!!chapter.data);

  const allChapters = books.data?.flatMap(book => book.chapters.map(item => ({ ...item, bookName: book.name }))) || [];
  const index = allChapters.findIndex(item => item.id === chapterId);
  const current = allChapters[index];
  const previous = allChapters[index - 1];
  const next = allChapters[index + 1];
  const version = versions.find(item => item.id === bibleId);
  const versionLabel = version?.abbreviation || version?.name || 'Versión';
  const reference = current ? `${current.bookName} ${current.number}` : '';
  // Someone who had read it before still has to read it for the plan of a group
  const isPlanned = biblePlans?.some(plan => plan.books.includes(chapterId.split('.')[0]) && !plan.read.includes(chapterId));
  const isRead = chaptersRead.includes(chapterId) && !isPlanned;

  const go = (id: string, verse?: string) => {
    setPanel(null);
    navigate(getPassagePath(bibleId, id, verse));
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (reference) saveBiblePosition({ bibleId, chapterId, reference });
  }, [bibleId, chapterId, reference]);

  // The verse to study is one of this chapter
  useEffect(() => setStudyVerse(null), [chapterId]);

  useEffect(() => {
    if (next) prefetch(bibleId, next.id);
  }, [bibleId, next, prefetch]);

  // The arrows of the keyboard turn the page
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (panel || studyTab || activeId || event.altKey || event.ctrlKey || event.metaKey || target.closest('input, textarea, select, [role="dialog"]')) return;
      const goal = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : undefined;
      if (goal) go(goal.id);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  // A chapter this version doesn't have, like the Old Testament in a New Testament
  if (books.data && !current && allChapters.length > 0) {
    const sameBook = books.data.find(book => book.id === chapterId.split('.')[0]);
    return <Navigate to={getPassagePath(bibleId, (sameBook?.chapters[0] || allChapters[0]).id)} replace />;
  }

  const checkLogin = () => {
    if (getToken()) return true;
    toast.info('Inicia sesión para guardarlo', {
      description: 'Tus subrayados, marcadores y avance se quedan en tu cuenta.',
      action: { label: 'Iniciar sesión', onClick: () => navigate('/auth') },
    });
    return false;
  };

  const highlight = async (created: NewPassageHighlight[], replacedIds: string[]) => {
    if (!checkLogin()) return;
    try {
      await Promise.all(created.map(item => bibleHighlights.create.mutateAsync({
        ...item, bible_id: bibleId, chapter_id: chapterId, ...toVisibility(audience),
      })));
      replacedIds.forEach(id => bibleHighlights.remove.mutate(id));
    } catch {
      // The hook already said it failed
    }
  };

  const toggleBookmark = () => {
    if (!checkLogin()) return;
    if (bookmark) bookmarks.remove.mutate(bookmark.id);
    else bookmarks.create.mutate({ bible_id: bibleId, chapter_id: chapterId, label: reference });
  };

  const goNext = () => {
    if (getToken() && !isRead) setRead.mutate({ chapterId, isRead: true });
    if (next) go(next.id);
  };

  const isLoading = books.isLoading || chapter.isLoading;
  const chapterText = chapter.data?.html.replace(/<[^>]+>/g, ' ') || '';
  const hasError = books.isError || chapter.isError;

  // A version the key can't read (a link, or one chosen with another key): the same chapter in the default one
  if (availableBibleId && availableBibleId !== bibleId) {
    return <Navigate to={getPassagePath(availableBibleId, chapterId)} replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-1 px-2">
          <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full" asChild>
            <Link to="/bible" aria-label="Volver a la biblioteca"><ArrowLeft /></Link>
          </Button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <Button variant="ghost" className={cn(toolClass, 'min-w-0')} onClick={() => setPanel('passage')} disabled={!books.data}>
              <span className="truncate">{reference || 'Cargando…'}</span>
              <ChevronDown className="shrink-0 opacity-60" />
            </Button>
            <Button variant="ghost" className={cn(toolClass, 'max-w-[8rem] shrink-0 text-muted-foreground')} onClick={() => setPanel('version')}>
              <span className="truncate">{versionLabel}</span>
            </Button>
          </div>
          <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full" aria-label="Buscar en la Biblia" onClick={() => setPanel('search')}><Search /></Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 rounded-full"
            aria-label="Estudio: griego, hebreo y mapas"
            title="Estudio: griego, hebreo y mapas"
            onClick={() => setStudyTab(studyVerse ? 'original' : 'places')}
            disabled={!chapter.data}
          >
            <GraduationCap />
          </Button>
          <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 rounded-full" aria-label="Texto y fondo" onClick={() => setPanel('settings')}><Type /></Button>
        </div>
      </header>

      <main className="mx-auto max-w-[40rem] px-6 pb-56 pt-10 sm:pt-14">
        {isLoading && <p role="status" className="text-center text-muted-foreground">Abriendo la Biblia…</p>}
        {hasError && (
          <div className="space-y-4 text-center">
            <p>No se pudo abrir este capítulo. Revisa tu conexión.</p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={() => { books.refetch(); chapter.refetch(); }}>Intentar otra vez</Button>
              <Button variant="ghost" onClick={() => setPanel('version')}>Elegir otra versión</Button>
            </div>
          </div>
        )}

        {current && chapter.data && (
          <article className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="absolute -right-2 -top-2 h-11 w-11 rounded-full"
              aria-label={`Marcador en ${reference}`}
              title={bookmark ? 'Quitar el marcador' : 'Guardar un marcador'}
              aria-pressed={!!bookmark}
              disabled={bookmarks.create.isPending || bookmarks.remove.isPending}
              onClick={toggleBookmark}
            >
              <Bookmark className={cn('!h-6 !w-6', bookmark && 'fill-brand')} />
            </Button>
            <header className="mb-10 text-center">
              <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">{current.bookName}</p>
              <h1 className="mt-1 font-serif text-8xl leading-none sm:text-9xl">
                <span className="sr-only">{current.bookName} </span>{current.number}
              </h1>
            </header>

            <div
              className={cn(settings.font === 'classic' ? 'font-reading' : 'font-sans', settings.justify && 'text-justify')}
              style={{ fontSize: settings.fontSize }}
            >
              <BibleText
                key={`${bibleId} ${chapterId}`}
                html={chapter.data.html}
                reference={reference}
                versionName={version?.name || versionLabel}
                highlights={shared.highlights}
                currentUserId={currentUserId}
                audience={audience}
                groups={currentUserId ? groups || [] : undefined}
                onAudienceChange={value => {
                  setChosenAudience(value);
                  localStorage.setItem(AUDIENCE_KEY, value);
                }}
                onOpenNotes={setActiveId}
                linkedVerse={searchParams.get('v')}
                onHighlight={highlight}
                onRemove={ids => ids.forEach(id => bibleHighlights.remove.mutate(id))}
                onStudy={(number, text) => {
                  setStudyVerse({ number, text });
                  setStudyTab('original');
                }}
              />
            </div>

            {chapter.data.copyright && <p className="mt-10 text-xs leading-relaxed text-muted-foreground">{chapter.data.copyright}</p>}

            <footer className="mt-14 space-y-3">
              {getToken() && (
                <Button
                  variant={isRead ? 'brand' : 'outline'}
                  className="w-full"
                  aria-pressed={isRead}
                  onClick={() => setRead.mutate({ chapterId, isRead: !isRead })}
                >
                  <Check />
                  {isRead ? 'Capítulo leído' : 'Marcar como leído'}
                </Button>
              )}
              {next && (
                <button
                  type="button"
                  onClick={goNext}
                  className="surface-ink group flex w-full items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span>
                    <span className="block text-sm text-paper/70">Sigue leyendo</span>
                    <span className="mt-1 block font-serif text-3xl">{next.bookName} {next.number}</span>
                  </span>
                  <ArrowRight className="h-6 w-6 shrink-0 text-brand transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
                </button>
              )}
            </footer>
          </article>
        )}
      </main>

      {/* Turning the page from the sides, where there's room */}
      {current && (
        <>
          {previous && (
            <Button variant="outline" size="icon" className="fixed left-6 top-1/2 hidden h-12 w-12 -translate-y-1/2 rounded-full bg-background lg:flex" aria-label={`Anterior: ${previous.bookName} ${previous.number}`} onClick={() => go(previous.id)}>
              <ChevronLeft />
            </Button>
          )}
          {next && (
            <Button variant="outline" size="icon" className="fixed right-6 top-1/2 hidden h-12 w-12 -translate-y-1/2 rounded-full bg-background lg:flex" aria-label={`Siguiente: ${next.bookName} ${next.number}`} onClick={() => go(next.id)}>
              <ChevronRight />
            </Button>
          )}
        </>
      )}

      {books.data && (
        <PassagePicker
          open={panel === 'passage'}
          onOpenChange={isOpen => setPanel(isOpen ? 'passage' : null)}
          books={books.data}
          currentChapterId={chapterId}
          chaptersRead={chaptersRead}
          onSelect={id => go(id)}
        />
      )}
      <VersionPicker
        open={panel === 'version'}
        onOpenChange={isOpen => setPanel(isOpen ? 'version' : null)}
        versions={versions}
        currentId={bibleId}
        onSelect={id => {
          setPanel(null);
          navigate(getPassagePath(id, chapterId));
        }}
      />
      <BibleSearch
        open={panel === 'search'}
        onOpenChange={isOpen => setPanel(isOpen ? 'search' : null)}
        bibleId={bibleId}
        versionName={version?.name || versionLabel}
        onSelect={result => go(result.chapterId, result.verse)}
      />
      <Sheet open={!!activeHighlight} onOpenChange={isOpen => !isOpen && setActiveId(null)}>
        <SheetContent
          side={isDesktop ? 'right' : 'bottom'}
          overlayClassName="bg-black/20"
          className="flex max-h-[85dvh] flex-col rounded-t-3xl p-0 sm:max-w-md lg:max-h-none lg:rounded-none [&>button:last-child]:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Notas de {activeHighlight?.reference}</SheetTitle>
            <SheetDescription>El subrayado y lo que escribieron sobre él</SheetDescription>
          </SheetHeader>
          {activeHighlight && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-2">
              <p className="px-4 pt-2 text-sm font-medium">{activeHighlight.reference}</p>
              <HighlightThread
                key={activeHighlight.id}
                highlight={toThreadHighlight(activeHighlight)}
                bookTitle={`${activeHighlight.reference}${version ? ` · ${versionLabel}` : ''}`}
                currentUserId={currentUserId}
                groups={groups || []}
                autoFocus={false}
                onClose={() => setActiveId(null)}
                onChangeColor={color => shared.update.mutate({ id: activeHighlight.id, color })}
                onChangeAudience={value => shared.update.mutate({ id: activeHighlight.id, ...toVisibility(value) })}
                onRemove={() => {
                  setActiveId(null);
                  bibleHighlights.remove.mutate(activeHighlight.id);
                }}
                onAddComment={text => checkLogin() && shared.addNote.mutate({ id: activeHighlight.id, text })}
                onAddVoiceNote={audio => checkLogin() && shared.addVoiceNote.mutate({ id: activeHighlight.id, audio })}
                onEditComment={(id, text) => shared.editNote.mutate({ id, text })}
                onDeleteComment={id => shared.deleteNote.mutate(id)}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      <StudySheet
        tab={studyTab}
        onTabChange={setStudyTab}
        isDesktop={isDesktop}
        chapterId={chapterId}
        reference={reference}
        verse={studyVerse}
        chapterText={chapterText}
      />

      <Sheet open={panel === 'settings'} onOpenChange={isOpen => setPanel(isOpen ? 'settings' : null)}>
        <SheetContent side={isDesktop ? 'right' : 'bottom'} overlayClassName="bg-black/20" className="rounded-t-3xl lg:rounded-none">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>Texto</SheetTitle>
            <SheetDescription className="sr-only">Fondo, letra y tamaño</SheetDescription>
          </SheetHeader>
          <SettingsPanel settings={settings} onChange={changeSettings} />
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default BibleReader;
