import { useId, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ALIGNMENTS, BACKGROUNDS, FONTS, FORMATS, POSITIONS, SIZES, type QuoteDesign } from '@/utils/quoteDesign';
import type { QuotePhoto } from '@/utils/quoteImage';

const DEFAULT_DARKNESS = 0.45;
const MAX_DARKNESS = 0.8;

const chipClass = [
  'flex h-9 cursor-pointer items-center gap-2 rounded-full border border-input px-3.5 text-sm transition-colors hover:border-foreground/40',
  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-popover',
].join(' ');

interface ChoiceProps<T extends string> {
  label: string;
  options: Record<T, { name: string }>;
  /** None is chosen when it's null */
  value: T | null;
  onChange: (value: T) => void;
  /** Colours instead of names */
  getSwatch?: (option: T) => CSSProperties;
  getStyle?: (option: T) => CSSProperties;
  children?: ReactNode;
}

const Choice = <T extends string>({ label, options, value, onChange, getSwatch, getStyle, children }: ChoiceProps<T>) => {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(options) as T[]).map(option => (
          <label
            key={option}
            title={getSwatch && options[option].name}
            style={getSwatch ? getSwatch(option) : getStyle?.(option)}
            className={cn(
              chipClass,
              getSwatch && 'w-9 px-0',
              value === option && (getSwatch
                ? 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
                : 'border-foreground bg-foreground text-background')
            )}
          >
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            <span className={cn(getSwatch && 'sr-only')}>{options[option].name}</span>
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
};

interface QuoteDesignerProps {
  design: QuoteDesign;
  photo: QuotePhoto | null;
  onChange: (changes: Partial<QuoteDesign>) => void;
  onChangePhoto: (photo: QuotePhoto | null) => void;
}

/** What can be changed in the image of a quote. The photo never leaves the device */
export const QuoteDesigner = ({ design, photo, onChange, onChangePhoto }: QuoteDesignerProps) => {
  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      onChangePhoto({ image, darkness: photo?.darkness ?? DEFAULT_DARKNESS });
    } catch {
      toast.error('No se pudo abrir la foto', { description: 'Prueba con una imagen JPG, PNG o WebP.' });
    }
    input.value = ''; // The same photo can be chosen again
  };

  return (
    <div className="space-y-4">
      <Choice label="Formato" options={FORMATS} value={design.format} onChange={format => onChange({ format })} />
      <Choice
        label="Fondo"
        options={BACKGROUNDS}
        value={photo ? null : design.background}
        onChange={background => {
          onChangePhoto(null);
          onChange({ background });
        }}
        getSwatch={option => {
          const { colors } = BACKGROUNDS[option];
          return { background: `linear-gradient(135deg, ${colors[0]}, ${colors[colors.length - 1]})` };
        }}
      >
        <label className={cn(chipClass, photo && 'border-foreground bg-foreground text-background')}>
          <input type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
          <ImagePlus aria-hidden className="h-4 w-4" />
          {photo ? 'Cambiar foto' : 'Tu foto'}
        </label>
      </Choice>
      {photo && (
        <label className="flex items-center gap-4 text-sm text-muted-foreground">
          Oscurecer la foto
          <input
            type="range"
            min={0}
            max={MAX_DARKNESS}
            step={0.05}
            value={photo.darkness}
            onChange={event => onChangePhoto({ ...photo, darkness: Number(event.target.value) })}
            className="min-w-0 flex-1 accent-foreground"
          />
        </label>
      )}
      <Choice
        label="Letra"
        options={FONTS}
        value={design.font}
        onChange={font => onChange({ font })}
        getStyle={option => ({ fontFamily: FONTS[option].family })}
      />
      <Choice label="Tamaño del texto" options={SIZES} value={design.size} onChange={size => onChange({ size })} />
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Choice label="Alineación" options={ALIGNMENTS} value={design.align} onChange={align => onChange({ align })} />
        <Choice label="Posición" options={POSITIONS} value={design.position} onChange={position => onChange({ position })} />
      </div>
    </div>
  );
};
