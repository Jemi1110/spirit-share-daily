import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { getToken } from '@/services/api';
import { getDefinition, getOriginalVerse, translateDefinition } from '@/services/originalText';
import { getBookNumber, isNewTestament } from '@/utils/bibleCanon';
import { BIBLE_PLACES, findPlaces, getMapEmbedUrl, getMapUrl, type BiblePlace } from '@/utils/biblePlaces';

export type StudyTab = 'original' | 'places';

type DefinitionLanguage = 'en' | 'es';
const LANGUAGE_KEY = 'study-language';

interface StudySheetProps {
  tab: StudyTab | null;
  onTabChange: (tab: StudyTab | null) => void;
  isDesktop: boolean;
  /** "JHN.3" */
  chapterId: string;
  /** "Juan 3" */
  reference: string;
  verse: { number: string; text: string } | null;
  /** To find the places it names */
  chapterText: string;
}

const TABS: { id: StudyTab; name: string }[] = [
  { id: 'original', name: 'Griego y hebreo' },
  { id: 'places', name: 'Lugares' },
];

/** The original words of a verse, and the places of the chapter on a map */
export const StudySheet = ({ tab, onTabChange, isDesktop, chapterId, reference, verse, chapterText }: StudySheetProps) => (
  <Sheet open={tab !== null} onOpenChange={isOpen => !isOpen && onTabChange(null)}>
    <SheetContent
      side={isDesktop ? 'right' : 'bottom'}
      overlayClassName="bg-black/20"
      className="flex max-h-[88dvh] flex-col gap-5 overflow-y-auto rounded-t-3xl sm:max-w-lg lg:max-h-none lg:rounded-none"
    >
      <SheetHeader className="text-left">
        <SheetTitle>Estudio</SheetTitle>
        <SheetDescription className="sr-only">Las palabras originales y los lugares de {reference}</SheetDescription>
      </SheetHeader>
      <div className="flex w-fit gap-1 rounded-full bg-muted p-1">
        {TABS.map(item => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => onTabChange(item.id)}
            className={cn(
              'h-9 rounded-full px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === item.id ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground'
            )}
          >
            {item.name}
          </button>
        ))}
      </div>
      {tab === 'original' && <OriginalWords chapterId={chapterId} reference={reference} verse={verse} />}
      {tab === 'places' && <Places reference={reference} chapterText={chapterText} />}
    </SheetContent>
  </Sheet>
);

const OriginalWords = ({ chapterId, reference, verse }: Pick<StudySheetProps, 'chapterId' | 'reference' | 'verse'>) => {
  const [bookId, chapter] = chapterId.split('.');
  const isNew = isNewTestament(bookId);
  const verseNumber = verse ? parseInt(verse.number, 10) : NaN;
  const [strongs, setStrongs] = useState<string | null>(null);

  const original = useQuery({
    queryKey: ['original-verse', chapterId, verseNumber],
    queryFn: () => getOriginalVerse(getBookNumber(bookId), Number(chapter), verseNumber, isNew),
    enabled: !!verse && !Number.isNaN(verseNumber) && getBookNumber(bookId) > 0,
    staleTime: Infinity,
  });
  const definition = useQuery({
    queryKey: ['strongs', strongs],
    queryFn: () => getDefinition(strongs!),
    enabled: !!strongs,
    staleTime: Infinity,
  });

  // Each reader keeps the language they chose
  const [language, setLanguage] = useState<DefinitionLanguage>(() => localStorage.getItem(LANGUAGE_KEY) === 'es' ? 'es' : 'en');
  const chooseLanguage = (next: DefinitionLanguage) => {
    setLanguage(next);
    localStorage.setItem(LANGUAGE_KEY, next);
  };
  const canTranslate = !!getToken();
  const inSpanish = language === 'es' && canTranslate;
  const translation = useQuery({
    queryKey: ['strongs-es', strongs],
    queryFn: () => translateDefinition(definition.data!),
    enabled: inSpanish && !!definition.data,
    staleTime: Infinity,
    retry: false,
  });
  const shown = inSpanish && translation.data ? translation.data : definition.data;

  useEffect(() => setStrongs(null), [chapterId, verseNumber]);

  if (!verse) {
    return (
      <p className="text-muted-foreground">
        Toca un versículo y elige el birrete de estudio para ver sus palabras en {isNew ? 'griego' : 'hebreo'}.
      </p>
    );
  }

  const originalLanguage = isNew ? 'griego' : 'hebreo';
  return (
    <div className="space-y-5">
      <div>
        <p className="font-medium">{reference}:{verse.number}</p>
        <p className="quote mt-1 text-base">{verse.text}</p>
      </div>

      {original.isLoading && <p role="status" className="text-muted-foreground">Buscando el texto en {originalLanguage}…</p>}
      {original.isError && <p>No se pudo cargar el texto en {originalLanguage}. Revisa tu conexión.</p>}
      {original.data && (
        <div>
          <p className="mb-3 text-sm text-muted-foreground">En {originalLanguage}. Toca una palabra para ver qué significa.</p>
          <ul
            dir={original.data.language === 'hebrew' ? 'rtl' : 'ltr'}
            lang={original.data.language === 'hebrew' ? 'he' : 'grc'}
            className="flex flex-wrap gap-1.5"
          >
            {original.data.words.map((word, index) => {
              const number = word.strongs[0];
              return (
                <li key={`${index}-${word.text}`}>
                  <button
                    type="button"
                    disabled={!number}
                    aria-pressed={!!number && strongs === number}
                    onClick={() => setStrongs(number)}
                    className={cn(
                      'flex flex-col items-center rounded-xl px-2.5 py-1.5 transition-colors hover:bg-muted disabled:hover:bg-transparent',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      number && strongs === number && 'bg-brand text-ink hover:bg-brand'
                    )}
                  >
                    <span className="text-2xl leading-snug">{word.text}</span>
                    {number && <span dir="ltr" className="text-[11px] opacity-70">{number}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {strongs && (
        <section aria-live="polite" className="rounded-2xl bg-muted p-4">
          {definition.isLoading && <p className="text-muted-foreground">Buscando {strongs}…</p>}
          {definition.isError && <p>No se pudo cargar la definición.</p>}
          {definition.data && shown && (
            <>
              <div role="group" aria-label="Idioma de la definición" className="mb-3 inline-flex rounded-full bg-background p-1 text-sm">
                {([['en', 'Inglés'], ['es', 'Español']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={language === value}
                    onClick={() => chooseLanguage(value)}
                    className={cn(
                      'rounded-full px-3 py-1 font-medium text-muted-foreground transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      language === value && 'bg-foreground text-background'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span lang={isNew ? 'grc' : 'he'} className="text-3xl">{definition.data.lexeme}</span>
                <span className="font-medium">{definition.data.transliteration}</span>
                <span className="text-sm text-muted-foreground">se pronuncia «{definition.data.pronunciation}» · {strongs}</span>
              </p>
              {inSpanish && translation.isLoading && <p role="status" className="mt-2 text-sm text-muted-foreground">Traduciendo al español…</p>}
              {inSpanish && translation.isError && (
                <p className="mt-2 text-sm">No se pudo traducir ahora. Te la mostramos en inglés; prueba otra vez más tarde.</p>
              )}
              {language === 'es' && !canTranslate && (
                <p className="mt-2 text-sm">Inicia sesión para verla en español.</p>
              )}
              {shown.shortDefinition && <p className="mt-2 font-medium">{shown.shortDefinition}</p>}
              <div
                lang={shown === definition.data ? 'en' : 'es'}
                className="mt-3 text-sm leading-relaxed [&_b]:font-medium [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol_ol]:list-[lower-alpha] [&_p]:mt-2"
                dangerouslySetInnerHTML={{ __html: shown.html }}
              />
              <p className="mt-3 text-xs text-muted-foreground">
                {shown === definition.data
                  ? `Definición en inglés, del léxico ${isNew ? 'griego de Thayer' : 'hebreo de Brown-Driver-Briggs'}.`
                  : `Traducción automática del léxico ${isNew ? 'griego de Thayer' : 'hebreo de Brown-Driver-Briggs'}. Puede tener errores: si dudas, mira el inglés.`}
              </p>
            </>
          )}
        </section>
      )}

      <p className="text-xs text-muted-foreground">
        Texto {isNew ? 'griego de Tischendorf' : 'hebreo del Códice de Leningrado'} con números Strong, de bolls.life.
      </p>
    </div>
  );
};

const Places = ({ reference, chapterText }: Pick<StudySheetProps, 'reference' | 'chapterText'>) => {
  const named = useMemo(() => findPlaces(chapterText), [chapterText]);
  const places = named.length > 0 ? named : BIBLE_PLACES;
  const [selected, setSelected] = useState<BiblePlace>(places[0]);
  useEffect(() => setSelected(places[0]), [places]);

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        {named.length > 0
          ? `${reference} ${named.length === 1 ? 'nombra este lugar' : `nombra ${named.length} lugares`}.`
          : `${reference} no nombra lugares de nuestro mapa. Explora los principales de la Biblia.`}
      </p>
      <div className="overflow-hidden rounded-2xl bg-muted">
        <iframe
          key={selected.name}
          title={`Mapa de ${selected.name}`}
          src={getMapEmbedUrl(selected)}
          loading="lazy"
          className="aspect-[4/3] w-full border-0"
        />
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <p>
            <span className="font-medium">{selected.name}</span>
            <span className="text-sm text-muted-foreground"> · {selected.kind}</span>
          </p>
          <a href={getMapUrl(selected)} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
            Mapa grande<ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
      <ul aria-label="Lugares" className="flex flex-wrap gap-1.5">
        {places.map(place => (
          <li key={place.name}>
            <button
              type="button"
              aria-pressed={selected.name === place.name}
              onClick={() => setSelected(place)}
              className={cn(
                'h-9 rounded-full border border-border px-3.5 text-sm transition-colors hover:bg-muted',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                selected.name === place.name && 'border-transparent bg-primary text-primary-foreground hover:bg-primary'
              )}
            >
              {place.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Ubicaciones aproximadas. Mapa de © OpenStreetMap.</p>
    </div>
  );
};
