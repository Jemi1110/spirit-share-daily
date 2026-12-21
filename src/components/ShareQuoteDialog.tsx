import { useEffect, useState } from 'react';
import { Copy, Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { drawQuoteImage, getImageName, getQuoteText, type Quote } from '@/utils/quoteImage';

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

/** Shares a verse or a phrase as an image, or as text on a social network */
export const ShareQuoteDialog = ({ quote, onClose }: ShareQuoteDialogProps) => {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!quote) return;
    let url = '';
    let isCurrent = true;
    drawQuoteImage(quote).then(blob => {
      if (!isCurrent) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch(() => toast.error('No se pudo crear la imagen'));
    return () => {
      isCurrent = false;
      setImage(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [quote]);

  if (!quote) return null;
  const text = getQuoteText(quote);
  const file = image && new File([image.blob], getImageName(quote), { type: 'image/png' });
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
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Compartir {quote.reference}</DialogTitle>
          <DialogDescription>Como imagen para tus historias, o como texto.</DialogDescription>
        </DialogHeader>

        <div className="mx-auto aspect-[4/5] w-full max-w-72 overflow-hidden rounded-2xl bg-ink shadow-lg">
          {image && <img src={image.url} alt={`Imagen con ${quote.reference}`} className="h-full w-full object-cover" />}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {'share' in navigator && (
            <Button variant="brand" onClick={share} disabled={!image} className="sm:col-span-2"><Share2 />Compartir</Button>
          )}
          <Button variant="outline" onClick={download} disabled={!image}><Download />Descargar imagen</Button>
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
      </DialogContent>
    </Dialog>
  );
};
