import { cn } from '@/lib/utils';
import { HIGHLIGHT_COLORS, colorVar, type HighlightColor } from './colors';

interface ColorPickerProps {
  value?: string;
  onSelect: (color: HighlightColor) => void;
  labelPrefix: string;
}

export const ColorPicker = ({ value, onSelect, labelPrefix }: ColorPickerProps) => (
  <div className="flex">
    {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map(color => {
      const label = `${labelPrefix} ${HIGHLIGHT_COLORS[color].toLowerCase()}`;
      return (
        <button
          key={color}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={value === undefined ? undefined : value === color}
          onClick={() => onSelect(color)}
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className={cn('h-5 w-5 rounded-full', value === color && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
            style={{ backgroundColor: `hsl(${colorVar(color)})` }}
          />
        </button>
      );
    })}
  </div>
);
