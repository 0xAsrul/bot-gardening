// state.js — the garden's state and every rule that changes it.
// One clear job: data + rules. Drawing lives in render.js, input in input.js.

import {
  CROPS,
  CROP_ORDER,
  SEASONS,
  WEATHERS,
  seasonOf,
  growthRate,
  rollWeather,
  rollPrice,
  WIN_TARGET,
  WATER_MAX,
  WATER_PER_PLOT,
  MOISTURE_MAX,
  DRY_DAYS_TO_WILT,
} from './crops.js';

export const PLOT_COLS = 5;
export const PLOT_ROWS = 4;
export const PLOT_COUNT = PLOT_COLS * PLOT_ROWS;

/** One empty plot: no crop, dry soil, never thirsty. */
function emptyPlot() {
  return { crop: null, points: 0, moisture: 30, dryDays: 0, wilted: false, justWatered: 0 };
}

/**
 * A fresh game. The garden is inherited half-grown on purpose: the opening
 * view already shows crops at several stages, and the player keeps them alive.
 */
export function createGame() {
  const plots = [];
  for (let i = 0; i < PLOT_COUNT; i++) plots.push(emptyPlot());
  const plantAt = (i, cropId, points, moisture) => {
    plots[i] = { crop: cropId, points, moisture, dryDays: 0, wilted: false, justWatered: 0 };
  };
  plantAt(0, 'tomat', 2, 70);
  plantAt(1, 'tomat', 1, 55);
  plantAt(2, 'wortel', 2, 80);
  plantAt(4, 'labu', 1, 60);
  plantAt(5, 'stroberi', 3, 65);
  plantAt(6, 'cabai', 2, 45);
  plantAt(8, 'bunga', 1, 75);
  plantAt(10, 'wortel', 1, 50);
  plantAt(13, 'stroberi', 1, 40);
  plantAt(16, 'cabai', 1, 55);

  const state = {
    day: 1,
    coins: 40,
    earned: 0,
    water: 80,
    weather: rollWeather(),
    forecast: [rollWeather(), rollWeather(), rollWeather()],
    plots,
    seeds: { wortel: 3, tomat: 2, cabai: 1, bunga: 2, stroberi: 1, labu: 0 },
    harvest: { wortel: 0, tomat: 0, cabai: 0, bunga: 0, stroberi: 0, labu: 0 },
    prices: {},
    selectedSeed: 'wortel',
    tool: 'seed',
    message: 'Selamat datang di kebunmu! Pilih benih, tanam, lalu siram.',
    messageKind: 'info',
    muted: false,
    over: false,
    won: false,
    harvestedTotal: 0,
    plantedTotal: 0,
    wateredTotal: 0,
    particles: [],
    hoverPlot: -1,
    hoverSeed: null,
    shake: 0,
  };
  for (const id of CROP_ORDER) state.prices[id] = rollPrice(CROPS[id]);
  return state;
}

/** Growth stage 0..4 of a plot: 0 seed mound, 1 sprout, 2 growing, 3 almost, 4 ripe. */
export function stageOf(plot) {
  if (!plot.crop) return -1;
  const crop = CROPS[plot.crop];
  if (plot.points >= crop.days) return 4;
  return Math.floor((plot.points / crop.days) * 4);
}

/** True when a plot holds a ripe crop ready to pick. */
export function isRipe(plot) {
  return plot.crop !== null && !plot.wilted && stageOf(plot) === 4;
}

/** Plant the selected seed on an empty plot. Returns a note for the player. */
export function plantSeed(state, index) {
  const plot = state.plots[index];
  if (state.over) return { ok: false, text: 'Musim sudah berakhir. Mulai kebun baru!' };
  if (plot.crop !== null) return { ok: false, text: 'Bedeng ini sudah ditanami.' };
  const id = state.selectedSeed;
  if (state.seeds[id] <= 0) return { ok: false, text: `Benih ${CROPS[id].name} habis — beli dulu di rak benih.` };
  state.seeds[id]--;
  state.plots[index] = { crop: id, points: 0, moisture: plot.moisture, dryDays: 0, wilted: false, justWatered: 0 };
  state.plantedTotal++;
  state.tool = 'seed';
  return { ok: true, text: `${CROPS[id].name} ditanam. Siram supaya tumbuh!`, sfx: 'plant' };
}

/** Water one plot with the can. Returns a note for the player. */
export function waterPlot(state, index) {
  const plot = state.plots[index];
  if (state.over) return { ok: false, text: 'Musim sudah berakhir. Mulai kebun baru!' };
  if (state.water < WATER_PER_PLOT) return { ok: false, text: 'Kendi air kosong! Isi ulang di sumur (R).' };
  state.water -= WATER_PER_PLOT;
  plot.moisture = MOISTURE_MAX;
  plot.justWatered = 1;
  state.wateredTotal++;
  const cropText = plot.crop ? ` ${CROPS[plot.crop].name} disiram.` : ' Tanah disiram.';
  return { ok: true, text: `Siram!${cropText}`, sfx: 'water' };
}

/** Pick a ripe crop, or clear a wilted one, by hand. Returns a note. */
export function harvestPlot(state, index) {
  const plot = state.plots[index];
  if (state.over) return { ok: false, text: 'Musim sudah berakhir. Mulai kebun baru!' };
  if (plot.wilted) {
    state.plots[index] = emptyPlot();
    return { ok: true, text: 'Tanaman layu dibersihkan. Bedeng siap ditanami lagi.', sfx: 'clear' };
  }
  if (!isRipe(plot)) {
    if (!plot.crop) return { ok: false, text: 'Bedeng ini kosong — tanam benih dulu.' };
    return { ok: false, text: `${CROPS[plot.crop].name} belum masak (tahap ${stageOf(plot) + 1}/5).` };
  }
  state.harvest[plot.crop]++;
  state.harvestedTotal++;
  state.plots[index] = { crop: null, points: 0, moisture: plot.moisture, dryDays: 0, wilted: false, justWatered: 0 };
  return { ok: true, text: `${CROPS[plot.crop].name} dipanen! Jual di rak panen.`, sfx: 'harvest' };
}

/** Buy one seed of the selected kind. Returns a note for the player. */
export function buySeed(state, id) {
  const crop = CROPS[id];
  if (state.over) return { ok: false, text: 'Musim sudah berakhir. Mulai kebun baru!' };
  if (state.coins < crop.seedPrice) return { ok: false, text: `Koin kurang: benih ${crop.name} ${crop.seedPrice} koin.` };
  state.coins -= crop.seedPrice;
  state.seeds[id]++;
  state.selectedSeed = id;
  state.tool = 'seed';
  return { ok: true, text: `Beli 1 benih ${crop.name} (${crop.seedPrice} koin).`, sfx: 'coin' };
}

/** Sell the whole harvest at today's market prices. Returns a note. */
export function sellHarvest(state) {
  let count = 0;
  let total = 0;
  for (const id of CROP_ORDER) {
    count += state.harvest[id];
    total += state.harvest[id] * state.prices[id];
    state.harvest[id] = 0;
  }
  if (count === 0) return { ok: false, text: 'Belum ada panen untuk dijual.' };
  state.coins += total;
  state.earned += total;
  return { ok: true, text: `Terjual ${count} panen seharga ${total} koin!`, sfx: 'coin' };
}

/** Refill the watering can at the well. Free, but the well is the only water. */
export function refillWater(state) {
  if (state.water >= WATER_MAX) return { ok: false, text: 'Kendi sudah penuh.' };
  state.water = WATER_MAX;
  return { ok: true, text: 'Kendi diisi penuh di sumur.', sfx: 'water' };
}

/** The season's name for a day, and the days left in the year. */
export function seasonName(day) {
  return seasonOf(day).name;
}

/** Run one night: grow crops, dry soil, roll tomorrow's weather and prices. */
export function endDay(state) {
  if (state.over) return { ok: false, text: 'Musim sudah berakhir. Mulai kebun baru!' };
  const weather = WEATHERS[state.weather];
  for (const plot of state.plots) {
    plot.justWatered = 0;
    if (state.weather === 'hujan') plot.moisture = MOISTURE_MAX;
    if (plot.crop === null || plot.wilted) {
      plot.moisture = Math.max(0, plot.moisture - weather.dry);
      continue;
    }
    if (plot.moisture > 0) {
      plot.points += growthRate(CROPS[plot.crop], state.day);
      plot.dryDays = 0;
    } else {
      plot.dryDays++;
      if (plot.dryDays >= DRY_DAYS_TO_WILT) plot.wilted = true;
    }
    plot.moisture = Math.max(0, plot.moisture - weather.dry);
  }
  state.day++;
  state.weather = state.forecast[0];
  state.forecast = [state.forecast[1], state.forecast[2], rollWeather()];
  for (const id of CROP_ORDER) state.prices[id] = rollPrice(CROPS[id]);
  if (state.day > SEASONS[SEASONS.length - 1].lastDay) {
    state.over = true;
    state.won = state.coins + harvestValue(state) >= WIN_TARGET;
    state.message = state.won
      ? `Panen raya! ${state.coins} koin — kamu Master Kebun!`
      : `Musim berakhir dengan ${state.coins} koin (target ${WIN_TARGET}). Coba lagi!`;
    state.messageKind = state.won ? 'good' : 'bad';
    return { ok: true, text: state.message, sfx: state.won ? 'win' : 'day' };
  }
  const ripe = state.plots.filter(isRipe).length;
  const thirsty = state.plots.filter((p) => p.crop && !p.wilted && p.moisture <= 0).length;
  let text = `Hari ${state.day}, musim ${seasonName(state.day)} — ${WEATHERS[state.weather].name}.`;
  if (ripe > 0) text += ` ${ripe} tanaman masak, siap panen!`;
  else if (thirsty > 0) text += ` ${thirsty} tanaman haus, siram dulu.`;
  else if (state.weather === 'hujan') text += ' Hujan menyiram semua bedeng.';
  return { ok: true, text, sfx: 'day' };
}

/** What the unharvested... the harvest on hand would sell for today. */
export function harvestValue(state) {
  let total = 0;
  for (const id of CROP_ORDER) total += state.harvest[id] * state.prices[id];
  return total;
}

/** Coins still needed to reach the win target. */
export function coinsToGo(state) {
  return Math.max(0, WIN_TARGET - (state.coins + harvestValue(state)));
}
