import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, startOfYear } from 'date-fns';
import { ArrowRight, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ShareQuoteDialog } from '@/components/ShareQuoteDialog';
import { Button } from '@/components/ui/button';
import { DEFAULT_PASSAGE, getBiblePosition, getPassagePath, isUploadedBible, useAvailableBibleId, useBibleVersions } from '@/hooks/useBible';
import { externalBibleAPI } from '@/services/bibleApi';
import { isCanonChapter } from '@/utils/bibleCanon';
import type { Quote } from '@/utils/quoteImage';

// One a day, the same for everybody
const VERSES = [
  'JHN.3.16', 'PSA.23.1', 'PHP.4.13', 'JER.29.11', 'ROM.8.28', 'ISA.41.10', 'PRO.3.5', 'MAT.11.28', 'PSA.46.1', 'JOS.1.9',
  '2CO.5.17', 'ROM.12.2', 'GAL.5.22', 'PSA.119.105', 'ISA.40.31', 'MAT.6.33', 'PHP.4.6', '1JN.4.19', 'HEB.11.1', 'LAM.3.22',
  'PSA.37.4', '1CO.13.4', 'EPH.2.8', 'JHN.14.6', 'MAT.5.14', 'PSA.91.1', 'ROM.5.8', '2TI.1.7', 'JAS.1.5', 'PSA.34.8', 'REV.21.4',
];

/** A verse for today, to start reading from it or share it */
export const VerseOfTheDay = () => {
  const { versions } = useBibleVersions();
  const [sharing, setSharing] = useState<Quote | null>(null);
  const position = getBiblePosition();
  // In the version the user reads, unless it's one they uploaded
  const bibleId = useAvailableBibleId(isUploadedBible(position.bibleId) ? DEFAULT_PASSAGE.bibleId : position.bibleId);
  const verseId = VERSES[differenceInCalendarDays(new Date(), startOfYear(new Date())) % VERSES.length];
  const { data: verse, isError } = useQuery({
    queryKey: ['verse-of-the-day', bibleId, verseId],
    queryFn: () => externalBibleAPI.getVerse(bibleId!, verseId),
    enabled: !!bibleId,
    staleTime: Infinity,
    retry: 1,
  });
  if (isError) return null;

  const [book, chapter, number] = verseId.split('.');
  const chapterId = `${book}.${chapter}`;
  const version = versions.find(item => item.id === bibleId)?.abbreviation;
  const text = verse?.content.replace(/¶/g, '').replace(/\s+/g, ' ').trim();

  return (
    <section aria-labelledby="verse-of-the-day" className="surface flex flex-col gap-6 sm:p-8">
      <h2 id="verse-of-the-day" className="text-sm font-medium text-muted-foreground">Versículo del día</h2>
      {text ? (
        <blockquote>
          <p className="text-balance font-serif text-2xl leading-tight sm:text-3xl">{text}</p>
          <footer className="mt-4">
            <span className="marker font-medium">{verse!.reference}</span>
            {version && <span className="ml-2 text-sm text-muted-foreground">{version}</span>}
          </footer>
        </blockquote>
      ) : (
        <div aria-hidden className="space-y-3">
          <div className="h-8 w-full animate-pulse rounded-lg bg-muted" />
          <div className="h-8 w-2/3 animate-pulse rounded-lg bg-muted" />
        </div>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {bibleId && isCanonChapter(chapterId) && (
          <Button variant="outline" asChild>
            <Link to={getPassagePath(bibleId, chapterId, number)}>Leer el capítulo<ArrowRight /></Link>
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={!text}
          onClick={() => setSharing({ text: text!, reference: verse!.reference, source: version })}
        >
          <Share2 />
          Compartir
        </Button>
      </div>
      <ShareQuoteDialog quote={sharing} onClose={() => setSharing(null)} />
    </section>
  );
};
