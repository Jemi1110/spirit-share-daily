import { MessageSquarePlus } from 'lucide-react';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import type { BookSelection } from '@/hooks/useTextSelection';
import { ColorPicker } from './ColorPicker';
import type { HighlightColor } from './colors';

const MENU_HEIGHT = 52;
const MENU_HALF_WIDTH = 170;

interface SelectionMenuProps {
  selection: BookSelection;
  onHighlight: (color: HighlightColor) => void;
  onAddNote: () => void;
}

/** Next to the text on desktop. At the bottom on mobile, where the phone shows its own menu next to the text. */
export const SelectionMenu = ({ selection, onHighlight, onAddNote }: SelectionMenuProps) => {
  const isDesktop = useIsDesktop();
  const { rect } = selection;

  const fitsAbove = rect.top > MENU_HEIGHT + 8;
  const top = fitsAbove ? rect.top - MENU_HEIGHT - 8 : Math.min(rect.bottom + 8, window.innerHeight - MENU_HEIGHT - 48);
  const center = rect.left + rect.width / 2;
  const left = Math.min(window.innerWidth - MENU_HALF_WIDTH - 8, Math.max(MENU_HALF_WIDTH + 8, center));

  return (
    <div
      role="toolbar"
      aria-label="Texto seleccionado"
      // Keeps the text selected while a button is pressed
      onMouseDown={event => event.preventDefault()}
      className="fixed bottom-24 left-1/2 z-40 flex h-[52px] -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover px-2 text-popover-foreground shadow-lg lg:bottom-auto"
      style={isDesktop ? { top, left } : undefined}
    >
      <ColorPicker onSelect={onHighlight} labelPrefix="Subrayar en" />
      <div className="mx-1 h-6 w-px bg-border" />
      <button
        type="button"
        onClick={onAddNote}
        className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MessageSquarePlus className="h-4 w-4" />
        Nota
      </button>
    </div>
  );
};
