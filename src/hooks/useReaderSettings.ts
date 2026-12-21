import { useCallback, useEffect, useState } from 'react';

export const READER_THEMES = { light: 'Claro', sepia: 'Sepia', gray: 'Gris', black: 'Negro' } as const;
export const READER_FONTS = { classic: 'Clásica', modern: 'Moderna' } as const;
export const FONT_SIZES = [15, 17, 19, 21, 24, 28];

export interface ReaderSettings {
  theme: keyof typeof READER_THEMES;
  font: keyof typeof READER_FONTS;
  fontSize: number;
  justify: boolean;
  /** Whose highlights and notes are shown next to the text */
  notes: 'all' | 'mine' | 'none';
}

const STORAGE_KEY = 'reader-settings';

const defaultSettings: ReaderSettings = { theme: 'light', font: 'classic', fontSize: 19, justify: false, notes: 'all' };

const loadSettings = (): ReaderSettings => {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return defaultSettings;
  }
};

export const useReaderSettings = () => {
  const [settings, setSettings] = useState(loadSettings);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  // On the root element, so panels rendered outside the page use the same colors
  useEffect(() => {
    document.documentElement.dataset.readerTheme = settings.theme;
    return () => {
      delete document.documentElement.dataset.readerTheme;
    };
  }, [settings.theme]);

  const changeSettings = useCallback((changes: Partial<ReaderSettings>) => {
    setSettings(current => ({ ...current, ...changes }));
  }, []);

  return { settings, changeSettings };
};
