/** Places of the Bible, where they are today. Approximate: some are known only by region */
export interface BiblePlace {
  name: string;
  /** Other ways the versions write it */
  aliases?: string[];
  kind: string;
  lat: number;
  lon: number;
  /** How much area the map shows around it, in degrees */
  zoom?: number;
}

const place = (name: string, kind: string, lat: number, lon: number, aliases?: string[], zoom?: number): BiblePlace => ({
  name, kind, lat, lon, aliases, zoom,
});

export const BIBLE_PLACES: BiblePlace[] = [
  place('Jerusalén', 'Ciudad', 31.778, 35.235, ['Sion', 'Salem']),
  place('Belén', 'Ciudad', 31.705, 35.2),
  place('Nazaret', 'Ciudad', 32.7, 35.297),
  place('Capernaúm', 'Ciudad', 32.881, 35.575, ['Capernaum', 'Cafarnaúm', 'Cafarnaum']),
  place('Caná', 'Aldea', 32.75, 35.34),
  place('Betania', 'Aldea', 31.771, 35.261),
  place('Betsaida', 'Ciudad', 32.91, 35.63),
  place('Emaús', 'Aldea', 31.84, 35.0),
  place('Getsemaní', 'Huerto', 31.779, 35.24),
  place('Gólgota', 'Colina', 31.778, 35.229, ['Calvario']),
  place('Monte de los Olivos', 'Monte', 31.778, 35.244, ['monte de los Olivos']),
  place('Galilea', 'Región', 32.82, 35.45, ['mar de Galilea', 'lago de Genesaret', 'mar de Tiberias'], 0.8),
  place('Samaria', 'Ciudad y región', 32.276, 35.19),
  place('Judea', 'Región', 31.6, 35.1, undefined, 0.9),
  place('Jericó', 'Ciudad', 31.871, 35.444),
  place('Jordán', 'Río', 32.3, 35.56, ['río Jordán'], 1),
  place('Hebrón', 'Ciudad', 31.532, 35.099),
  place('Beerseba', 'Ciudad', 31.244, 34.841, ['Beer-seba', 'Berseba']),
  place('Betel', 'Ciudad', 31.93, 35.22),
  place('Siquem', 'Ciudad', 32.213, 35.281),
  place('Silo', 'Ciudad', 32.055, 35.289),
  place('Jope', 'Puerto', 32.054, 34.752),
  place('Cesarea', 'Puerto', 32.5, 34.89),
  place('Gaza', 'Ciudad', 31.5, 34.47),
  place('Tiro', 'Puerto', 33.27, 35.2),
  place('Sidón', 'Puerto', 33.56, 35.37),
  place('Monte Carmelo', 'Monte', 32.73, 35.05, ['Carmelo']),
  place('Monte Sinaí', 'Monte', 28.539, 33.973, ['Sinaí', 'Horeb'], 1.5),
  place('Egipto', 'País', 29.85, 31.25, undefined, 4),
  place('Gosén', 'Región', 30.8, 31.8, undefined, 1.5),
  place('Moab', 'Región', 31.5, 35.8, undefined, 1),
  place('Edom', 'Región', 30.7, 35.6, undefined, 1.2),
  place('Damasco', 'Ciudad', 33.513, 36.292),
  place('Harán', 'Ciudad', 36.865, 39.031),
  place('Ur de los caldeos', 'Ciudad', 30.962, 46.103, undefined, 2),
  place('Babilonia', 'Ciudad', 32.536, 44.421, undefined, 2),
  place('Nínive', 'Ciudad', 36.359, 43.153, undefined, 2),
  place('Susa', 'Ciudad', 32.19, 48.25, undefined, 2),
  place('Montes de Ararat', 'Montes', 39.7, 44.3, ['Ararat'], 2),
  place('Antioquía', 'Ciudad', 36.202, 36.16),
  place('Tarso', 'Ciudad', 36.918, 34.895),
  place('Chipre', 'Isla', 35.1, 33.4, undefined, 2),
  place('Galacia', 'Región', 39.9, 32.8, undefined, 3),
  place('Éfeso', 'Ciudad', 37.941, 27.342, ['Efeso']),
  place('Esmirna', 'Ciudad', 38.42, 27.14),
  place('Pérgamo', 'Ciudad', 39.13, 27.18),
  place('Tiatira', 'Ciudad', 38.92, 27.84),
  place('Sardis', 'Ciudad', 38.49, 28.04),
  place('Filadelfia', 'Ciudad', 38.35, 28.52),
  place('Laodicea', 'Ciudad', 37.83, 29.11),
  place('Colosas', 'Ciudad', 37.79, 29.26),
  place('Patmos', 'Isla', 37.31, 26.55),
  place('Filipos', 'Ciudad', 41.012, 24.285),
  place('Tesalónica', 'Ciudad', 40.64, 22.944),
  place('Berea', 'Ciudad', 40.52, 22.2),
  place('Atenas', 'Ciudad', 37.972, 23.727),
  place('Corinto', 'Ciudad', 37.906, 22.878),
  place('Creta', 'Isla', 35.24, 24.8, undefined, 2),
  place('Malta', 'Isla', 35.9, 14.4),
  place('Roma', 'Ciudad', 41.893, 12.483),
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const patterns = BIBLE_PLACES.map(item => ({
  place: item,
  pattern: new RegExp(`(^|[^\\p{L}])(${[item.name, ...(item.aliases || [])].map(escape).join('|')})(?![\\p{L}])`, 'u'),
}));

/** The places a text names, in the order they first appear */
export const findPlaces = (text: string) => patterns
  .map(({ place: item, pattern }) => ({ place: item, index: text.search(pattern) }))
  .filter(({ index }) => index >= 0)
  .sort((a, b) => a.index - b.index)
  .map(({ place: item }) => item);

export const getMapEmbedUrl = ({ lat, lon, zoom = 0.4 }: BiblePlace) => {
  const box = [lon - zoom * 1.4, lat - zoom, lon + zoom * 1.4, lat + zoom].map(value => value.toFixed(3)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${lat},${lon}`;
};

export const getMapUrl = ({ lat, lon }: BiblePlace) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=10/${lat}/${lon}`;
