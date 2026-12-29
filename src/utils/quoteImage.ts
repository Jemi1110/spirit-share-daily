import { LOGO_BUBBLE, LOGO_FIRST_HALF, LOGO_FONT, LOGO_SECOND_HALF, LOGO_SIZE, LOGO_STROKE } from '@/utils/logo';
import { BACKGROUNDS, FONTS, FORMATS, PHOTO_COLORS, POSITIONS, SIZES, type QuoteDesign } from '@/utils/quoteDesign';

/** A verse or a phrase drawn as an image, to share it on social networks */
export interface Quote {
  text: string;
  /** "Juan 3:16" or the title of a book */
  reference: string;
  /** "NBLA", or the author */
  source?: string;
}

/** A photo behind the text, darkened from 0 to 1 so that it can be read */
export interface QuotePhoto {
  image: ImageBitmap;
  darkness: number;
}

const MARGIN = 96;
const LOGO_HEIGHT = 72;
const LOGO_GAP = 18;
const LOGO_FONT_SIZE = 50;
const LINE_HEIGHT = 1.2;
const MIN_FONT_SIZE = 40;
const MARK_FONT = '220px "Instrument Serif", Georgia, serif';
const MARK_GAP = 44;
const REFERENCE_HEIGHT = 60;
const REFERENCE_PADDING = 16;
const SOURCE_HEIGHT = 54;
// Between the text and what is above and below it
const TEXT_GAP = 64;

const SANS = 'Geist, system-ui, sans-serif';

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
const fitText = (context: CanvasRenderingContext2D, text: string, width: number, height: number, maxSize: number, font: (size: number) => string) => {
  for (let size = maxSize; size >= MIN_FONT_SIZE; size -= 4) {
    context.font = font(size);
    const lines = wrap(context, text, width);
    const fits = lines.length * size * LINE_HEIGHT <= height && lines.every(line => context.measureText(line).width <= width);
    if (fits) return { size, lines };
  }
  const size = MIN_FONT_SIZE;
  context.font = font(size);
  const maxLines = Math.floor(height / (size * LINE_HEIGHT));
  const lines = wrap(context, text, width);
  if (lines.length <= maxLines) return { size, lines };
  const shown = lines.slice(0, maxLines);
  shown[maxLines - 1] = `${shown[maxLines - 1].replace(/[\s,.;:]*\S*$/, '')}…`;
  return { size, lines: shown };
};

/** Fills the image with the photo, cutting what is left over on the sides */
const drawPhoto = (context: CanvasRenderingContext2D, { image, darkness }: QuotePhoto, width: number, height: number) => {
  const scale = Math.max(width / image.width, height / image.height);
  const [drawnWidth, drawnHeight] = [image.width * scale, image.height * scale];
  context.drawImage(image, (width - drawnWidth) / 2, (height - drawnHeight) / 2, drawnWidth, drawnHeight);
  context.fillStyle = `rgb(0 0 0 / ${darkness})`;
  context.fillRect(0, 0, width, height);
};

export const drawQuoteImage = async (quote: Quote, design: QuoteDesign, photo?: QuotePhoto | null): Promise<Blob> => {
  const { width, height, insetY } = FORMATS[design.format];
  const { family, weight } = FONTS[design.font];
  const textFont = (size: number) => `${weight} ${size}px ${family}`;
  const nameFont = `600 ${LOGO_FONT_SIZE}px ${LOGO_FONT}`;
  await Promise.all([
    document.fonts.load(textFont(64), quote.text),
    document.fonts.load(MARK_FONT, '“'),
    document.fonts.load(`500 40px ${SANS}`, quote.reference),
    document.fonts.load(`400 32px ${SANS}`, quote.source),
    document.fonts.load(nameFont),
  ]).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const { colors } = BACKGROUNDS[design.background];
  const { text, accent, onAccent } = photo ? PHOTO_COLORS : BACKGROUNDS[design.background];
  const contentWidth = width - MARGIN * 2;
  /** Where something that wide starts */
  const getLeft = (itemWidth: number) => (design.align === 'center' ? (width - itemWidth) / 2 : MARGIN);
  /** Letters have some space on their left: this places what is seen of them, not the space */
  const fillText = (value: string, y: number) => {
    const { actualBoundingBoxLeft: before, actualBoundingBoxRight: after } = context.measureText(value);
    context.fillText(value, getLeft(before + after) + before, y);
  };

  if (photo) {
    drawPhoto(context, photo, width, height);
  } else {
    const gradient = context.createLinearGradient(0, 0, width, height);
    colors.forEach((stop, index) => gradient.addColorStop(index, stop));
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }

  // The logo: the bubble without the space around it, and the name centred on its height
  const bubble = new Path2D(LOGO_BUBBLE);
  const bubbleInset = 2;
  const scale = LOGO_HEIGHT / (LOGO_SIZE - bubbleInset * 2);
  context.font = nameFont;
  context.letterSpacing = `${-0.03 * LOGO_FONT_SIZE}px`;
  const name = context.measureText('Strahan');
  const logoLeft = getLeft(LOGO_HEIGHT + LOGO_GAP + name.actualBoundingBoxLeft + name.actualBoundingBoxRight);
  context.fillStyle = text;
  context.fillText(
    'Strahan',
    logoLeft + LOGO_HEIGHT + LOGO_GAP + name.actualBoundingBoxLeft,
    insetY + (LOGO_HEIGHT + name.actualBoundingBoxAscent - name.actualBoundingBoxDescent) / 2
  );
  context.letterSpacing = '0px';
  context.save();
  context.translate(logoLeft, insetY);
  context.scale(scale, scale);
  context.translate(-bubbleInset, -bubbleInset);
  context.fillStyle = accent;
  context.fill(bubble);
  context.strokeStyle = onAccent;
  context.lineWidth = LOGO_STROKE;
  context.lineCap = 'round';
  [LOGO_FIRST_HALF, LOGO_SECOND_HALF].forEach(path => context.stroke(new Path2D(path)));
  context.restore();

  // The reference on a stroke of highlighter, and the version or the author under it
  const referenceTop = height - insetY - REFERENCE_HEIGHT - (quote.source ? SOURCE_HEIGHT : 0);
  context.font = `500 40px ${SANS}`;
  const referenceWidth = Math.min(context.measureText(quote.reference).width, contentWidth - REFERENCE_PADDING * 2);
  const referenceLeft = getLeft(referenceWidth + REFERENCE_PADDING * 2);
  context.fillStyle = accent;
  context.fillRect(referenceLeft, referenceTop, referenceWidth + REFERENCE_PADDING * 2, REFERENCE_HEIGHT);
  context.fillStyle = onAccent;
  context.fillText(quote.reference, referenceLeft + REFERENCE_PADDING, referenceTop + 44, referenceWidth);
  if (quote.source) {
    context.fillStyle = text;
    context.globalAlpha = 0.75;
    context.font = `400 32px ${SANS}`;
    const sourceWidth = Math.min(context.measureText(quote.source).width, contentWidth);
    context.fillText(quote.source, getLeft(sourceWidth), height - insetY, contentWidth);
    context.globalAlpha = 1;
  }

  // The quote mark and the text move together
  context.font = MARK_FONT;
  const mark = context.measureText('“');
  const markHeight = mark.actualBoundingBoxAscent + mark.actualBoundingBoxDescent;
  const top = insetY + LOGO_HEIGHT + TEXT_GAP;
  const available = referenceTop - TEXT_GAP - top;
  const { size, lines } = fitText(context, quote.text, contentWidth, available - markHeight - MARK_GAP, SIZES[design.size].max, textFont);
  const blockHeight = markHeight + MARK_GAP + lines.length * size * LINE_HEIGHT;
  const blockTop = top + (available - blockHeight) * POSITIONS[design.position].share;
  context.fillStyle = accent;
  context.font = MARK_FONT;
  fillText('“', blockTop + mark.actualBoundingBoxAscent);
  context.fillStyle = text;
  context.font = textFont(size);
  lines.forEach((line, index) => fillText(line, blockTop + markHeight + MARK_GAP + size * 0.9 + index * size * LINE_HEIGHT));

  // A photo as PNG is slow to make and weighs several times more
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => (blob ? resolve(blob) : reject(new Error('No image'))), photo ? 'image/jpeg' : 'image/png', 0.92
  ));
};

export const getQuoteText = (quote: Quote) => `«${quote.text}»\n${quote.reference}${quote.source ? ` (${quote.source})` : ''}`;

export const getImageName = (quote: Quote, type: string) => `${quote.reference.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'cita'}.${type === 'image/jpeg' ? 'jpg' : 'png'}`;
