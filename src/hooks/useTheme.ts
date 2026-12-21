import { useSyncExternalStore } from 'react';

type Theme = 'dark' | 'light';

const STORAGE_KEY = 'bibly-theme';
const listeners = new Set<() => void>();

let theme: Theme = localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';

const applyTheme = () => {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.classList.toggle('light', theme === 'light');
};

// On load, so pages without a theme button follow it too
applyTheme();

const toggleTheme = () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(STORAGE_KEY, theme);
  applyTheme();
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useTheme = () => ({ theme: useSyncExternalStore(subscribe, () => theme), toggleTheme });
