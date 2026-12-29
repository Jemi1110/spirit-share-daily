import { useEffect, useState } from 'react';
import { Copy, Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { QuoteDesigner } from '@/components/QuoteDesigner';
import { getSavedDesign, saveDesign, type QuoteDesign } from '@/utils/quoteDesign';
import { drawQuoteImage, getImageName, getQuoteText, type Quote, type QuotePhoto } from '@/utils/quoteImage';

interface ShareQuoteDialogProps {
  /** Closed when there's none */
  quote: Quote | null;
  onClose: () => void;
}

const SOCIAL_LINKS = [
  { name: 'WhatsApp', url: (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}` },
  { name: 'X', url: (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}` },
  { name: 'Telegram', url: (text: string) => `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(text)}` },
];

// Moving the slider asks for many images in a row
const DRAW_DELAY_MS = 60;

/** Shares a verse or a phrase as an image the user can design, or as text on a social network */
export const ShareQuoteDialog = ({ quote, onClose }: ShareQuoteDialogProps) => (
  quote && <ShareQuote quote={quote} onClose={onClose} />
);

const ShareQuote = ({ quote, onClose }: { quote: Quote; onClose: () => void }) => {
  const [design, setDesign] = useState(getSavedDesign);
  const [photo, setPhoto] = useState<QuotePhoto | null>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  // The last image stays in view while the next one is drawn, but it's not the one to share
  const [isDrawing, setIsDrawing] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    setIsDrawing(true);
    const timeout = setTimeout(async () => {
      try {
        const blob = await drawQuoteImage(quote, design, photo);
        if (!isCurrent) return;
        setImage({ blob, url: URL.createObjectURL(blob) });
        setIsDrawing(false);
      } catch {
        if (isCurrent) toast.error('No se pudo crear la imagen');
      }
    }, DRAW_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timeout);
    };
  }, [quote, design, photo]);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  const changeDesign = (changes: Partial<QuoteDesign>) => {
    const next = { ...design, ...changes };
    setDesign(next);
    saveDesign(next);
  };

  const text = getQuoteText(quote);
  const file = image && new File([image.blob], getImageName(quote, image.blob.type), { type: image.blob.type });
  const canShareFile = !!file && !!navigator.canShare?.({ files: [file] });

  const share = async () => {
    try {
      await navigator.share(canShareFile ? { files: [file!], text } : { text });
    } catch {
      // Closed without sharing
    }
  };

  const download = () => {
    if (!image || !file) return;
    const link = document.createElement('a');
    link.href = image.url;
    link.download = file.name;
    link.click();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Texto copiado');
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  return (
    <Dialog open onOpenChange={isOpen => !isOpen && onClose()}>
      <DialogContent className="max-h-[92dvh] sm:max-w-md md:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Compartir {quote.reference}</DialogTitle>
          <DialogDescription>Diseña la imagen a tu gusto, o envía solo el texto.</DialogDescription>
        </DialogHeader>

        <div className="grid min-w-0 gap-6 md:grid-cols-[18rem_minmax(0,1fr)] md:items-start">
          {/* Always in view, to see each change */}
          <div className="sticky -top-6 z-10 -mx-6 flex h-[36dvh] items-center justify-center bg-popover px-6 py-3 md:top-0 md:mx-0 md:h-[32rem] md:max-h-[70dvh] md:p-0">
            {image && (
              <img
                src={image.url}
                alt={`Imagen con ${quote.reference}`}
                className="max-h-full max-w-full rounded-2xl shadow-lg ring-1 ring-foreground/10"
              />
            )}
          </div>
          <div className="min-w-0 space-y-6">
            <QuoteDesigner design={design} photo={photo} onChange={changeDesign} onChangePhoto={setPhoto} />
            <div className="grid gap-2 sm:grid-cols-2">
              {'share' in navigator && (
                <Button variant="brand" onClick={share} disabled={isDrawing} className="sm:col-span-2"><Share2 />Compartir</Button>
              )}
              <Button variant="outline" onClick={download} disabled={isDrawing}><Download />Descargar imagen</Button>
              <Button variant="outline" onClick={copy}><Copy />Copiar texto</Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="text-muted-foreground">Enviar el texto por</span>
              {SOCIAL_LINKS.map(network => (
                <a
                  key={network.name}
                  href={network.url(text)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {network.name}
                </a>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
