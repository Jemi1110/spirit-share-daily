/** How the image of a quote looks. What the user picks stays for the next one, except the photo */

// The space at the top and bottom keeps the text clear of what Instagram draws over a story
export const FORMATS = {
  post: { name: 'Publicación', width: 1080, height: 1350, insetY: 96 },
  story: { name: 'Historia', width: 1080, height: 1920, insetY: 250 },
  square: { name: 'Cuadrada', width: 1080, height: 1080, insetY: 88 },
};

const INK = '#151513';
const PAPER = '#f6f6f4';
const BRAND = '#e0f728';

interface Background {
  name: string;
  /** One colour, or a gradient from corner to corner */
  colors: [string] | [string, string];
  text: string;
  /** The quote mark, the logo's bubble and the stroke under the reference */
  accent: string;
  onAccent: string;
}

export const BACKGROUNDS = {
  ink: { name: 'Negro', colors: [INK], text: PAPER, accent: BRAND, onAccent: INK },
  paper: { name: 'Papel', colors: [PAPER], text: INK, accent: INK, onAccent: BRAND },
  brand: { name: 'Verde lima', colors: [BRAND], text: INK, accent: INK, onAccent: BRAND },
  forest: { name: 'Bosque', colors: ['#0c1f17', '#2c6146'], text: PAPER, accent: BRAND, onAccent: INK },
  night: { name: 'Noche', colors: ['#12142b', '#454a8c'], text: PAPER, accent: BRAND, onAccent: INK },
  dawn: { name: 'Amanecer', colors: ['#fbdcb4', '#ee9b83'], text: INK, accent: INK, onAccent: '#fbdcb4' },
} satisfies Record<string, Background>;

export const PHOTO_COLORS: Omit<Background, 'name' | 'colors'> = { text: '#ffffff', accent: BRAND, onAccent: INK };

export const FONTS = {
  serif: { name: 'Clásica', family: '"Instrument Serif", Georgia, serif', weight: 400 },
  reading: { name: 'Libro', family: 'Literata, Georgia, serif', weight: 500 },
  sans: { name: 'Moderna', family: 'Geist, system-ui, sans-serif', weight: 600 },
};

/** The largest the text can be. Long texts get smaller until they fit */
export const SIZES = {
  small: { name: 'Pequeño', max: 60 },
  medium: { name: 'Mediano', max: 84 },
  large: { name: 'Grande', max: 116 },
};

export const ALIGNMENTS = { left: { name: 'Izquierda' }, center: { name: 'Centro' } };

export const POSITIONS = { top: { name: 'Arriba', share: 0 }, middle: { name: 'En medio', share: 0.5 }, bottom: { name: 'Abajo', share: 1 } };

export interface QuoteDesign {
  format: keyof typeof FORMATS;
  background: keyof typeof BACKGROUNDS;
  font: keyof typeof FONTS;
  size: keyof typeof SIZES;
  align: keyof typeof ALIGNMENTS;
  position: keyof typeof POSITIONS;
}

const DEFAULT_DESIGN: QuoteDesign = {
  format: 'post', background: 'ink', font: 'serif', size: 'medium', align: 'left', position: 'middle',
};

const OPTIONS = {
  format: FORMATS, background: BACKGROUNDS, font: FONTS, size: SIZES, align: ALIGNMENTS, position: POSITIONS,
};

const STORAGE_KEY = 'quote-design';

export const getSavedDesign = (): QuoteDesign => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    // Only what still exists
    const valid = Object.entries(OPTIONS).filter(([key, options]) => Object.keys(options).includes(saved?.[key]));
    return { ...DEFAULT_DESIGN, ...Object.fromEntries(valid.map(([key]) => [key, saved[key]])) };
  } catch {
    return DEFAULT_DESIGN;
  }
};

export const saveDesign = (design: QuoteDesign) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(design));
  } catch {
    // Without storage, the next image starts from the default design
  }
};
