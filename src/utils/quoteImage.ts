/** A verse or a phrase drawn as an image, to share it on social networks */
export interface Quote {
  text: string;
  /** "Juan 3:16" or the title of a book */
  reference: string;
  /** "NBLA", or the author */
  source?: string;
}

// Instagram's portrait size
const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 96;
const TEXT_TOP = 330;
const TEXT_BOTTOM = HEIGHT - 300;
const MAX_FONT_SIZE = 84;
const MIN_FONT_SIZE = 40;

const SERIF = '"Instrument Serif", Georgia, serif';
const SANS = 'Geist, system-ui, sans-serif';

const color = (name: string, fallback: string) => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value ? `hsl(${value})` : fallback;
};

const wrap = (context: CanvasRenderingContext2D, text: string, width: number) => {
  const lines: string[] = [];
  let line = '';
  text.split(/\s+/).forEach(word => {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines;
};

/** The largest size at which the text fits. Text too long for the smallest one is cut */
const fitText = (context: CanvasRenderingContext2D, text: string) => {
  const width = WIDTH - MARGIN * 2;
  for (let size = MAX_FONT_SIZE; size >= MIN_FONT_SIZE; size -= 4) {
    context.font = `${size}px ${SERIF}`;
    const lines = wrap(context, text, width);
    if (lines.length * size * 1.2 <= TEXT_BOTTOM - TEXT_TOP) return { size, lines };
  }
  const size = MIN_FONT_SIZE;
  context.font = `${size}px ${SERIF}`;
  const maxLines = Math.floor((TEXT_BOTTOM - TEXT_TOP) / (size * 1.2));
  const lines = wrap(context, text, width).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s,.;:]*\S*$/, '')}…`;
  return { size, lines };
};

export const drawQuoteImage = async (quote: Quote): Promise<Blob> => {
  await Promise.all([
    document.fonts.load(`64px ${SERIF}`),
    document.fonts.load(`500 32px ${SANS}`),
  ]).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  const ink = color('--ink', '#151513');
  const paper = color('--paper', '#f5f5f2');
  const brand = color('--brand', '#e1f52e');

  context.fillStyle = ink;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.fillStyle = paper;
  context.font = `56px ${SERIF}`;
  context.textBaseline = 'alphabetic';
  context.fillText('Strahan', MARGIN, MARGIN + 40);

  // An opening quote mark, in the highlighter's colour
  context.fillStyle = brand;
  context.font = `220px ${SERIF}`;
  context.fillText('“', MARGIN - 12, TEXT_TOP + 10);

  const { size, lines } = fitText(context, quote.text);
  const lineHeight = size * 1.2;
  const blockHeight = lines.length * lineHeight;
  const top = TEXT_TOP + (TEXT_BOTTOM - TEXT_TOP - blockHeight) / 2;
  context.fillStyle = paper;
  context.font = `${size}px ${SERIF}`;
  lines.forEach((line, index) => context.fillText(line, MARGIN, top + size + index * lineHeight));

  // The reference on a stroke of highlighter
  context.font = `500 40px ${SANS}`;
  const referenceWidth = context.measureText(quote.reference).width;
  const referenceY = HEIGHT - MARGIN - 70;
  context.fillStyle = brand;
  context.fillRect(MARGIN - 14, referenceY - 40, Math.min(referenceWidth + 28, WIDTH - MARGIN * 2 + 28), 56);
  context.fillStyle = ink;
  context.fillText(quote.reference, MARGIN, referenceY, WIDTH - MARGIN * 2);

  if (quote.source) {
    context.fillStyle = paper;
    context.globalAlpha = 0.7;
    context.font = `32px ${SANS}`;
    context.fillText(quote.source, MARGIN, HEIGHT - MARGIN + 10, WIDTH - MARGIN * 2);
    context.globalAlpha = 1;
  }

  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'));
};

export const getQuoteText = (quote: Quote) => `«${quote.text}»\n${quote.reference}${quote.source ? ` (${quote.source})` : ''}`;

export const getImageName = (quote: Quote) => `${quote.reference.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'cita'}.png`;
