/** A book of the Bible. The ids are the ones of the Bible API, and the same in every version */
interface CanonBook {
  id: string;
  name: string;
  chapters: number;
}

interface CanonSection {
  name: string;
  testament: 'old' | 'new';
  books: CanonBook[];
}

const section = (testament: 'old' | 'new', name: string, books: [string, string, number][]): CanonSection => ({
  name,
  testament,
  books: books.map(([id, bookName, chapters]) => ({ id, name: bookName, chapters })),
});

export const BIBLE_SECTIONS: CanonSection[] = [
  section('old', 'Pentateuco', [
    ['GEN', 'Génesis', 50], ['EXO', 'Éxodo', 40], ['LEV', 'Levítico', 27], ['NUM', 'Números', 36], ['DEU', 'Deuteronomio', 34],
  ]),
  section('old', 'Históricos', [
    ['JOS', 'Josué', 24], ['JDG', 'Jueces', 21], ['RUT', 'Rut', 4], ['1SA', '1 Samuel', 31], ['2SA', '2 Samuel', 24],
    ['1KI', '1 Reyes', 22], ['2KI', '2 Reyes', 25], ['1CH', '1 Crónicas', 29], ['2CH', '2 Crónicas', 36],
    ['EZR', 'Esdras', 10], ['NEH', 'Nehemías', 13], ['EST', 'Ester', 10],
  ]),
  section('old', 'Poesía y sabiduría', [
    ['JOB', 'Job', 42], ['PSA', 'Salmos', 150], ['PRO', 'Proverbios', 31], ['ECC', 'Eclesiastés', 12], ['SNG', 'Cantares', 8],
  ]),
  section('old', 'Profetas mayores', [
    ['ISA', 'Isaías', 66], ['JER', 'Jeremías', 52], ['LAM', 'Lamentaciones', 5], ['EZK', 'Ezequiel', 48], ['DAN', 'Daniel', 12],
  ]),
  section('old', 'Profetas menores', [
    ['HOS', 'Oseas', 14], ['JOL', 'Joel', 3], ['AMO', 'Amós', 9], ['OBA', 'Abdías', 1], ['JON', 'Jonás', 4], ['MIC', 'Miqueas', 7],
    ['NAM', 'Nahúm', 3], ['HAB', 'Habacuc', 3], ['ZEP', 'Sofonías', 3], ['HAG', 'Hageo', 2], ['ZEC', 'Zacarías', 14], ['MAL', 'Malaquías', 4],
  ]),
  section('new', 'Evangelios y Hechos', [
    ['MAT', 'Mateo', 28], ['MRK', 'Marcos', 16], ['LUK', 'Lucas', 24], ['JHN', 'Juan', 21], ['ACT', 'Hechos', 28],
  ]),
  section('new', 'Cartas de Pablo', [
    ['ROM', 'Romanos', 16], ['1CO', '1 Corintios', 16], ['2CO', '2 Corintios', 13], ['GAL', 'Gálatas', 6], ['EPH', 'Efesios', 6],
    ['PHP', 'Filipenses', 4], ['COL', 'Colosenses', 4], ['1TH', '1 Tesalonicenses', 5], ['2TH', '2 Tesalonicenses', 3],
    ['1TI', '1 Timoteo', 6], ['2TI', '2 Timoteo', 4], ['TIT', 'Tito', 3], ['PHM', 'Filemón', 1],
  ]),
  section('new', 'Otras cartas y Apocalipsis', [
    ['HEB', 'Hebreos', 13], ['JAS', 'Santiago', 5], ['1PE', '1 Pedro', 5], ['2PE', '2 Pedro', 3], ['1JN', '1 Juan', 5],
    ['2JN', '2 Juan', 1], ['3JN', '3 Juan', 1], ['JUD', 'Judas', 1], ['REV', 'Apocalipsis', 22],
  ]),
];

const CANON_BOOKS = BIBLE_SECTIONS.flatMap(({ books }) => books);

export const getCanonBook = (bookId: string) => CANON_BOOKS.find(book => book.id === bookId);

/** 1 for Genesis, 66 for Revelation */
export const getBookNumber = (bookId: string) => CANON_BOOKS.findIndex(book => book.id === bookId) + 1;
export const isNewTestament = (bookId: string) =>
  BIBLE_SECTIONS.some(({ testament, books }) => testament === 'new' && books.some(book => book.id === bookId));

/** "Juan 3", for a chapter id like "JHN.3" */
export const getChapterName = (chapterId: string) => {
  const [bookId, chapter] = chapterId.split('.');
  return `${getCanonBook(bookId)?.name || bookId} ${chapter}`;
};
export const isCanonChapter = (chapterId: string) => !!getCanonBook(chapterId.split('.')[0]);

/** To compare names however they're written: "1 Crónicas" and "1cronicas" are the same */
export const simplifyName = (name: string) =>
  name.normalize('NFD').replace(/[̀-ͯ\s.]/g, '').toLowerCase();

/** The book with that id or Spanish name, if it's one of the 66 */
export const findCanonBook = (name: string) => {
  const target = simplifyName(name);
  return CANON_BOOKS.find(book => [book.id, book.name].some(item => simplifyName(item) === target));
};

/** "JHN.3" for "Juan 3", "Juan 3:16" or "Juan 3-5", where it starts. Nothing if it isn't a passage */
export const findChapterId = (text: string) => {
  const [, name, chapter] = /^(.*\p{L})\.?\s*(\d+)(?:\s*[:.,\-–]\s*\d[\d\s:.,\-–]*)?$/u.exec(text.trim()) || [];
  const book = name && findCanonBook(name);
  return book && Number(chapter) >= 1 && Number(chapter) <= book.chapters ? `${book.id}.${Number(chapter)}` : undefined;
};
