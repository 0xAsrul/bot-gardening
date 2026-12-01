// crops.js — every plant, season and weather rule of Taman Empat Musim.
// One clear job: data only. No drawing, no input, no state changes here.

/** The six crops you can grow. `days` is how many watered days to maturity. */
export const CROPS = {
  wortel: {
    id: 'wortel',
    name: 'Wortel Emas',
    color: '#e8862e',
    leaf: '#3f8f3a',
    days: 2,
    seedPrice: 4,
    basePrice: 7,
    season: 'Semi',
    blurb: 'Tumbuh cepat di musim apa pun.',
  },
  tomat: {
    id: 'tomat',
    name: 'Tomat Senja',
    color: '#d9382b',
    leaf: '#2e7d32',
    days: 3,
    seedPrice: 8,
    basePrice: 14,
    season: 'Panas',
    blurb: 'Manis dan merah di musim panas.',
  },
  cabai: {
    id: 'cabai',
    name: 'Cabai Pelangi',
    color: '#c0392b',
    leaf: '#2e7d32',
    days: 3,
    seedPrice: 9,
    basePrice: 18,
    season: 'Panas',
    blurb: 'Pedas, dan berubah warna saat masak.',
  },
  bunga: {
    id: 'bunga',
    name: 'Bunga Mentari',
    color: '#f2c200',
    leaf: '#3f8f3a',
    days: 2,
    seedPrice: 5,
    basePrice: 9,
    season: 'Semi',
    blurb: 'Mekar menghadap matahari pagi.',
  },
  stroberi: {
    id: 'stroberi',
    name: 'Stroberi Embun',
    color: '#e84393',
    leaf: '#2e7d32',
    days: 4,
    seedPrice: 12,
    basePrice: 24,
    season: 'Semi',
    blurb: 'Manis berembun, favorit musim semi.',
  },
  labu: {
    id: 'labu',
    name: 'Labu Bulan',
    color: '#e67e22',
    leaf: '#2e7d32',
    days: 4,
    seedPrice: 14,
    basePrice: 27,
    season: 'Gugur',
    blurb: 'Besar dan tenang di musim gugur.',
  },
};

/** The order the seed shelf shows them in. */
export const CROP_ORDER = ['wortel', 'tomat', 'cabai', 'bunga', 'stroberi', 'labu'];

/** Four seasons, seven days each, one 28-day year. */
export const SEASONS = [
  { id: 'Semi', name: 'Semi', color: '#7ec850', firstDay: 1, lastDay: 7 },
  { id: 'Panas', name: 'Panas', color: '#f2b705', firstDay: 8, lastDay: 14 },
  { id: 'Gugur', name: 'Gugur', color: '#e8862e', firstDay: 15, lastDay: 21 },
  { id: 'Dingin', name: 'Dingin', color: '#7fb3d5', firstDay: 22, lastDay: 28 },
];

/** The season a day number falls in. */
export function seasonOf(day) {
  for (const s of SEASONS) if (day >= s.firstDay && day <= s.lastDay) return s;
  return SEASONS[0];
}

/** How many growth points a watered crop gains in one day. */
export function growthRate(crop, day) {
  const season = seasonOf(day);
  if (season.id === 'Dingin') return 0.5;
  if (crop.season === season.id) return 2;
  return 1;
}

/** The three weathers, with what each does to the garden overnight. */
export const WEATHERS = {
  cerah: { id: 'cerah', name: 'Cerah', icon: '☀', dry: 40, blurb: 'Matahari penuh, tanah cepat kering.' },
  berawan: { id: 'berawan', name: 'Berawan', icon: '☁', dry: 25, blurb: 'Awan menahan air di tanah.' },
  hujan: { id: 'hujan', name: 'Hujan', icon: '☂', dry: 0, blurb: 'Hujan menyiram semua bedeng gratis.' },
};

/** Roll tomorrow's weather: sun most often, rain about a quarter of days. */
export function rollWeather() {
  const r = Math.random();
  if (r < 0.5) return 'cerah';
  if (r < 0.75) return 'berawan';
  return 'hujan';
}

/** Today's market price for a crop: its base price, nudged up or down. */
export function rollPrice(crop) {
  const factor = 0.8 + Math.random() * 0.5;
  return Math.max(1, Math.round(crop.basePrice * factor));
}

/** Coins needed to win: earn this much by the end of day 28. */
export const WIN_TARGET = 200;
/** Water a full tank holds; one watering costs WATER_PER_PLOT. */
export const WATER_MAX = 100;
export const WATER_PER_PLOT = 10;
/** Moisture a watering adds, and what a plot loses overnight (before weather). */
export const MOISTURE_MAX = 100;
/** Days a crop survives with no water before it wilts. */
export const DRY_DAYS_TO_WILT = 2;
