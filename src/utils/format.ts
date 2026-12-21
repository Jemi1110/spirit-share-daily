const WORDS_PER_MINUTE = 200;

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export const getReadingMinutes = (text: string) =>
  Math.max(1, Math.ceil(text.trim().split(/\s+/).length / WORDS_PER_MINUTE));

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
