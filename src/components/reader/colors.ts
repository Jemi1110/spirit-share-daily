export const HIGHLIGHT_COLORS = {
  yellow: 'Amarillo',
  green: 'Verde',
  blue: 'Azul',
  pink: 'Rosa',
  purple: 'Morado',
  orange: 'Naranja',
} as const;

export type HighlightColor = keyof typeof HIGHLIGHT_COLORS;

/** Defined in styles/reader.css */
export const colorVar = (color: string) => `var(--highlight-${color in HIGHLIGHT_COLORS ? color : 'yellow'})`;
