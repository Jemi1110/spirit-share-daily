import { ArrowLeft, Bookmark, List, MessageSquareText, Type, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export type ReaderPanel = 'index' | 'notes' | 'readers' | 'settings';

const PANEL_BUTTONS: { panel: ReaderPanel; label: string; Icon: LucideIcon }[] = [
  { panel: 'index', label: 'Índice', Icon: List },
  { panel: 'notes', label: 'Notas', Icon: MessageSquareText },
  { panel: 'readers', label: 'Lectores', Icon: Users },
  { panel: 'settings', label: 'Texto', Icon: Type },
];

const itemClass = 'flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-14 lg:flex-none';

interface ReaderNavProps {
  openPanel: ReaderPanel | null;
  onOpenPanel: (panel: ReaderPanel) => void;
  onBookmark: () => void;
  chapter: number;
  totalChapters: number;
  /** Undefined while the book is still loading */
  percent?: number;
  /** Percentage to reach today, for books with a reading plan */
  todayTarget?: number;
}

/** Icons on the left on desktop, at the bottom on mobile. The progress is always at the bottom. */
export const ReaderNav = ({ openPanel, onOpenPanel, onBookmark, chapter, totalChapters, percent, todayTarget }: ReaderNavProps) => (
  <div className="fixed inset-x-0 bottom-0 z-30 bg-background lg:contents">
    <div className="relative flex h-7 items-center justify-center gap-2 border-t border-border text-xs tabular-nums text-muted-foreground lg:fixed lg:bottom-0 lg:left-[4.5rem] lg:right-0 lg:z-20 lg:h-9 lg:bg-background">
      <div className="absolute -top-px left-0 h-0.5 bg-primary" style={{ width: `${percent ?? 0}%` }} />
      <span>Capítulo {chapter} de {totalChapters}</span>
      <span aria-hidden>·</span>
      <span>{percent === undefined ? 'Cargando…' : `${percent}%`}</span>
      {percent !== undefined && todayTarget !== undefined && (
        <>
          <span aria-hidden>·</span>
          <span>{percent >= todayTarget ? 'Al día' : `Hoy: ${todayTarget}%`}</span>
        </>
      )}
    </div>

    <nav
      aria-label="Lector"
      className="flex px-1 pb-[env(safe-area-inset-bottom)] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[4.5rem] lg:flex-col lg:items-center lg:gap-1 lg:border-r lg:border-border lg:bg-background lg:py-3"
    >
      <Link to="/bible" className={cn(itemClass, 'lg:mb-4')}>
        <ArrowLeft className="h-5 w-5" />
        Salir
      </Link>
      {PANEL_BUTTONS.map(({ panel, label, Icon }) => (
        <button
          key={panel}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={openPanel === panel}
          onClick={() => onOpenPanel(panel)}
          className={cn(itemClass, openPanel === panel && 'bg-muted text-foreground')}
        >
          <Icon className="h-5 w-5" />
          {label}
        </button>
      ))}
      <button type="button" aria-label="Guardar un marcador aquí" title="Guardar un marcador aquí" onClick={onBookmark} className={itemClass}>
        <Bookmark className="h-5 w-5" />
        Marcar
      </button>
    </nav>
  </div>
);
