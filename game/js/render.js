// render.js — everything the player sees, drawn on one canvas.
// One clear job: drawing + layout. Rules live in state.js, input in input.js.

import { CROPS, CROP_ORDER, SEASONS, WEATHERS, seasonOf } from './crops.js';
import { PLOT_COLS, PLOT_ROWS, stageOf, isRipe, harvestValue, coinsToGo } from './state.js';

/** The canvas is fixed at 1280x720 and scaled by CSS to fit the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** Every hit region, in canvas pixels. input.js reads these. */
export const LAYOUT = {
  topBar: { x: 0, y: 0, w: 1280, h: 58 },
  leftPanel: { x: 0, y: 58, w: 208, h: 662 },
  rightPanel: { x: 1072, y: 58, w: 208, h: 662 },
  seedRows: { x: 8, y: 92, w: 192, h: 42, gap: 4 },
  toolButtons: { x: 8, y: 378, w: 60, h: 46, gap: 6 },
  sellButton: { x: 8, y: 626, w: 192, h: 38 },
  calendar: { x: 1102, y: 96, cell: 23, gap: 2, rowH: 30 },
  endDayButton: { x: 860, y: 652, w: 198, h: 48 },
  well: { x: 348, y: 648, w: 76, h: 56 },
  muteButton: { x: 1208, y: 10, w: 30, h: 30 },
  helpButton: { x: 1244, y: 10, w: 30, h: 30 },
  plots: { x0: 228, y0: 78, w: 158, h: 128, gapX: 10, gapY: 12 },
  restartButton: { x: 540, y: 470, w: 200, h: 52 },
};

/** Plot index at a canvas point, or -1. */
export function plotAt(x, y) {
  const p = LAYOUT.plots;
  for (let r = 0; r < PLOT_ROWS; r++) {
    for (let c = 0; c < PLOT_COLS; c++) {
      const px = p.x0 + c * (p.w + p.gapX);
      const py = p.y0 + r * (p.h + p.gapY);
      if (x >= px && x < px + p.w && y >= py && y < py + p.h) return r * PLOT_COLS + c;
    }
  }
  return -1;
}

/** Seed-row crop id at a canvas point, or null. */
export function seedRowAt(x, y) {
  const s = LAYOUT.seedRows;
  if (x < s.x || x >= s.x + s.w) return null;
  for (let i = 0; i < CROP_ORDER.length; i++) {
    const ry = s.y + i * (s.h + s.gap);
    if (y >= ry && y < ry + s.h) return CROP_ORDER[i];
  }
  return null;
}

/** Tool id ('seed' | 'water' | 'hand') at a canvas point, or null. */
export function toolAt(x, y) {
  const t = LAYOUT.toolButtons;
  if (y < t.y || y >= t.y + t.h) return null;
  const ids = ['seed', 'water', 'hand'];
  for (let i = 0; i < 3; i++) {
    const bx = t.x + i * (t.w + t.gap);
    if (x >= bx && x < bx + t.w) return ids[i];
  }
  return null;
}

/** True when a point is inside a rectangle. */
function inside(x, y, r) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export const hitSell = (x, y) => inside(x, y, LAYOUT.sellButton);
export const hitEndDay = (x, y) => inside(x, y, LAYOUT.endDayButton);
export const hitWell = (x, y) => inside(x, y, LAYOUT.well);
export const hitMute = (x, y) => inside(x, y, LAYOUT.muteButton);
export const hitHelp = (x, y) => inside(x, y, LAYOUT.helpButton);
export const hitRestart = (x, y) => inside(x, y, LAYOUT.restartButton);

// ---------------------------------------------------------------- helpers

/** Rounded-rectangle path. */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A filled circle. */
function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A leaf: a small ellipse rotated around its base. */
function leaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The sun icon used for clear weather. */
function drawSun(ctx, x, y, r) {
  ctx.strokeStyle = '#e8a100';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2));
    ctx.lineTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
    ctx.stroke();
  }
  dot(ctx, x, y, r, '#f2c200');
}

/** The cloud icon used for cloudy weather. */
function drawCloud(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 7 * s, 0, Math.PI * 2);
  ctx.arc(x + 8 * s, y - 3 * s, 8 * s, 0, Math.PI * 2);
  ctx.arc(x + 16 * s, y, 7 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 7 * s, y, 23 * s, 6 * s);
}

/** A water droplet. */
function drawDroplet(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 8 * s);
  ctx.quadraticCurveTo(x + 7 * s, y + 2 * s, x, y + 7 * s);
  ctx.quadraticCurveTo(x - 7 * s, y + 2 * s, x, y - 8 * s);
  ctx.fill();
}

/** A small watering can, tilted when `pouring`. */
function drawCan(ctx, x, y, s, pouring) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pouring ? -0.5 : -0.15);
  ctx.fillStyle = '#3f7fb5';
  rr(ctx, -12 * s, -8 * s, 24 * s, 16 * s, 4 * s);
  ctx.fill();
  ctx.fillStyle = '#2f6390';
  ctx.fillRect(-14 * s, -10 * s, 6 * s, 4 * s);
  ctx.strokeStyle = '#2f6390';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(12 * s, -4 * s);
  ctx.lineTo(22 * s, -12 * s);
  ctx.stroke();
  dot(ctx, 23 * s, -13 * s, 3.5 * s, '#7fb3d5');
  ctx.restore();
}

// ---------------------------------------------------------------- plants

/**
 * One crop at one growth stage, drawn inside a plot.
 * Stage 0: seed mound. 1: sprout. 2: growing leaves. 3: young plant.
 * 4: ripe — each crop shows its own fruit, so every stage reads at a glance.
 */
export function drawPlant(ctx, cx, baseY, size, cropId, stage, wilted) {
  const crop = CROPS[cropId];
  const s = size / 100;
  ctx.save();
  if (wilted) ctx.globalAlpha = 0.55;
  if (stage === 0) {
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 4 * s, 16 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    dot(ctx, cx - 5 * s, baseY - 8 * s, 2.5 * s, '#c9a06a');
    dot(ctx, cx + 4 * s, baseY - 7 * s, 2.5 * s, '#c9a06a');
    dot(ctx, cx, baseY - 10 * s, 2.5 * s, '#c9a06a');
    ctx.restore();
    return;
  }
  const stemH = stage === 1 ? 14 * s : stage === 2 ? 26 * s : 34 * s;
  const topY = baseY - stemH;
  ctx.strokeStyle = wilted ? '#8a7a4a' : crop.leaf;
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + 3 * s, baseY - stemH / 2, cx, topY);
  ctx.stroke();
  const leafColor = wilted ? '#8a7a4a' : crop.leaf;
  leaf(ctx, cx, baseY - stemH * 0.45, 16 * s, -0.9, leafColor);
  leaf(ctx, cx, baseY - stemH * 0.6, 16 * s, 0.9, leafColor);
  if (stage >= 2) {
    leaf(ctx, cx, topY + 6 * s, 14 * s, -1.4, leafColor);
    leaf(ctx, cx, topY + 6 * s, 14 * s, 1.4, leafColor);
  }
  if (stage === 1) {
    leaf(ctx, cx, topY, 12 * s, -0.5, leafColor);
    leaf(ctx, cx, topY, 12 * s, 0.5, leafColor);
  }
  if (stage === 3) {
    dot(ctx, cx - 7 * s, topY + 8 * s, 4 * s, crop.color);
    dot(ctx, cx + 7 * s, topY + 6 * s, 4 * s, crop.color);
  }
  if (stage === 4) {
    if (cropId === 'wortel') {
      ctx.fillStyle = crop.color;
      ctx.beginPath();
      ctx.moveTo(cx - 9 * s, baseY - 16 * s);
      ctx.lineTo(cx + 9 * s, baseY - 16 * s);
      ctx.lineTo(cx, baseY + 2 * s);
      ctx.closePath();
      ctx.fill();
      leaf(ctx, cx - 4 * s, baseY - 16 * s, 14 * s, -0.6, '#3f8f3a');
      leaf(ctx, cx + 4 * s, baseY - 16 * s, 14 * s, 0.6, '#3f8f3a');
    } else if (cropId === 'labu') {
      dot(ctx, cx, baseY - 14 * s, 17 * s, crop.color);
      ctx.strokeStyle = '#c96a1e';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(cx, baseY - 14 * s, 10 * s, -1.2, 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, baseY - 14 * s, 10 * s, Math.PI - 1.2, Math.PI + 1.2);
      ctx.stroke();
    } else if (cropId === 'bunga') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = crop.color;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 11 * s, topY + Math.sin(a) * 11 * s, 7 * s, 4 * s, a, 0, Math.PI * 2);
        ctx.fill();
      }
      dot(ctx, cx, topY, 8 * s, '#8a5a1a');
    } else if (cropId === 'stroberi') {
      for (const [dx, dy] of [[-9, 6], [8, 4], [0, 12]]) {
        ctx.fillStyle = crop.color;
        ctx.beginPath();
        ctx.moveTo(cx + dx * s - 5 * s, topY + dy * s);
        ctx.quadraticCurveTo(cx + dx * s, topY + (dy + 10) * s, cx + dx * s + 5 * s, topY + dy * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (cropId === 'cabai') {
      for (const [dx, dy, rot] of [[-10, 8, 0.5], [9, 6, -0.4], [0, 14, 0.1]]) {
        ctx.save();
        ctx.translate(cx + dx * s, topY + dy * s);
        ctx.rotate(rot);
        ctx.fillStyle = dx < 0 ? '#e74c3c' : dx > 0 ? '#f2c200' : '#27ae60';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4 * s, 9 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // tomat: a cluster of round red fruit.
      dot(ctx, cx - 9 * s, topY + 8 * s, 7 * s, crop.color);
      dot(ctx, cx + 9 * s, topY + 6 * s, 7 * s, crop.color);
      dot(ctx, cx, topY + 14 * s, 8 * s, crop.color);
    }
  }
  if (wilted) {
    ctx.strokeStyle = '#6b5a2a';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 14 * s, baseY - 26 * s);
    ctx.lineTo(cx + 14 * s, baseY - 6 * s);
    ctx.stroke();
  }
  ctx.restore();
}

/** A mini plant glyph for the seed shelf (stage 4, small). */
function drawSeedIcon(ctx, x, y, cropId) {
  drawPlant(ctx, x, y + 8, 34, cropId, 4, false);
}

// ---------------------------------------------------------------- panels

function panelTitle(ctx, x, y, text) {
  ctx.fillStyle = '#4a7c2e';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** The top bar: title, coins, day and season, weather, water tank, buttons. */
function drawTopBar(ctx, state, ui) {
  ctx.fillStyle = '#fff8e7';
  ctx.fillRect(0, 0, VIEW_W, 58);
  ctx.fillStyle = '#4a7c2e';
  ctx.fillRect(0, 58, VIEW_W, 3);
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Taman Empat Musim', 16, 36);
  dot(ctx, 330, 30, 11, '#f2b705');
  ctx.fillStyle = '#8a5a1a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('K', 330, 34);
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${state.coins} koin`, 348, 36);
  const season = seasonOf(state.day);
  ctx.fillStyle = season.color;
  rr(ctx, 500, 12, 190, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Hari ${Math.min(state.day, 28)} / 28 • ${season.name}`, 595, 35);
  const w = WEATHERS[state.weather];
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  if (state.weather === 'cerah') drawSun(ctx, 730, 29, 9);
  else if (state.weather === 'berawan') drawCloud(ctx, 722, 29, 1, '#9fb3c8');
  else {
    drawCloud(ctx, 722, 26, 1, '#7f96ab');
    drawDroplet(ctx, 728, 42, 0.7, '#3f7fb5');
    drawDroplet(ctx, 738, 42, 0.7, '#3f7fb5');
  }
  ctx.fillText(w.name, 752, 35);
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('Air', 850, 35);
  ctx.fillStyle = '#dfe9d8';
  rr(ctx, 884, 18, 150, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#3f7fb5';
  const fillW = Math.max(4, 150 * (state.water / 100));
  rr(ctx, 884, 18, fillW, 20, 10);
  ctx.fill();
  ctx.fillStyle = 884 + fillW > 959 ? '#ffffff' : '#2e5a1a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.water}`, 959, 33);
  ctx.textAlign = 'left';
  const mute = LAYOUT.muteButton;
  ctx.fillStyle = '#e8f0df';
  rr(ctx, mute.x, mute.y, mute.w, mute.h, 6);
  ctx.fill();
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.muted ? '✕' : '♪', mute.x + 15, mute.y + 20);
  const help = LAYOUT.helpButton;
  ctx.fillStyle = '#e8f0df';
  rr(ctx, help.x, help.y, help.w, help.h, 6);
  ctx.fill();
  ctx.fillStyle = '#2e5a1a';
  ctx.fillText('?', help.x + 15, help.y + 20);
  ctx.textAlign = 'left';
}

/** The left shelf: seeds to plant, tools, and the harvest to sell. */
function drawLeftPanel(ctx, state, ui) {
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(0, 58, 208, 662);
  ctx.fillStyle = '#d8c9a3';
  ctx.fillRect(208, 58, 2, 662);
  panelTitle(ctx, 10, 86, 'BENIH — klik untuk pilih');
  const s = LAYOUT.seedRows;
  for (let i = 0; i < CROP_ORDER.length; i++) {
    const id = CROP_ORDER[i];
    const crop = CROPS[id];
    const ry = s.y + i * (s.h + s.gap);
    const selected = state.selectedSeed === id && state.tool === 'seed';
    ctx.fillStyle = selected ? '#ffe9a8' : '#fff8e7';
    rr(ctx, s.x, ry, s.w, s.h, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#e8a100' : '#d8c9a3';
    ctx.lineWidth = selected ? 3 : 1;
    rr(ctx, s.x, ry, s.w, s.h, 8);
    ctx.stroke();
    drawSeedIcon(ctx, s.x + 22, ry + 12, id);
    ctx.fillStyle = '#2e3a1a';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(crop.name, s.x + 42, ry + 17);
    ctx.fillStyle = '#6a7a55';
    ctx.font = '12px system-ui, sans-serif';
    const fav = crop.season === seasonOf(state.day).name ? ' ★' : '';
    ctx.fillText(`${crop.days} hari • ${crop.seedPrice} koin${fav}`, s.x + 42, ry + 33);
    ctx.fillStyle = state.seeds[id] > 0 ? '#2e5a1a' : '#b03030';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`×${state.seeds[id]}`, s.x + s.w - 8, ry + 25);
    ctx.textAlign = 'left';
  }
  panelTitle(ctx, 10, 372, 'ALAT');
  const t = LAYOUT.toolButtons;
  const tools = [
    { id: 'seed', name: 'Benih', draw: (x, y) => leaf(ctx, x, y + 6, 16, -0.4, '#3f8f3a') },
    { id: 'water', name: 'Siram', draw: (x, y) => drawCan(ctx, x, y + 2, 0.9, false) },
    { id: 'hand', name: 'Panen', draw: (x, y) => { dot(ctx, x - 6, y, 5, '#e84393'); dot(ctx, x + 6, y, 5, '#d9382b'); dot(ctx, x, y + 7, 5, '#f2c200'); } },
  ];
  for (let i = 0; i < 3; i++) {
    const bx = t.x + i * (t.w + t.gap);
    const active = state.tool === tools[i].id;
    ctx.fillStyle = active ? '#7ec850' : '#fff8e7';
    rr(ctx, bx, t.y, t.w, t.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#2e5a1a' : '#d8c9a3';
    ctx.lineWidth = active ? 3 : 1;
    rr(ctx, bx, t.y, t.w, t.h, 8);
    ctx.stroke();
    tools[i].draw(bx + t.w / 2, t.y + 14);
    ctx.fillStyle = active ? '#ffffff' : '#2e5a1a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tools[i].name, bx + t.w / 2, t.y + 40);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#6a7a55';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('★ = musim favorit tanaman ini', 10, 442);
  panelTitle(ctx, 10, 470, 'PANEN — klik JUAL');
  let hy = 480;
  for (const id of CROP_ORDER) {
    const crop = CROPS[id];
    ctx.fillStyle = '#2e3a1a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(crop.name, 10, hy + 10);
    ctx.fillStyle = '#8a5a1a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${state.harvest[id]} × ${state.prices[id]} koin`, 198, hy + 10);
    ctx.textAlign = 'left';
    hy += 24;
  }
  const sell = LAYOUT.sellButton;
  const value = harvestValue(state);
  ctx.fillStyle = value > 0 ? '#e8a100' : '#c9c2ae';
  rr(ctx, sell.x, sell.y, sell.w, sell.h, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(value > 0 ? `JUAL SEMUA — ${value} koin` : 'JUAL SEMUA', sell.x + sell.w / 2, sell.y + 24);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6a7a55';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Harga pasar berubah tiap pagi.', 10, 686);
  ctx.fillText('Tanam yang musimnya suka!', 10, 702);
}

/** The right panel: season calendar, forecast, target and market prices. */
function drawRightPanel(ctx, state, ui) {
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(1072, 58, 208, 662);
  ctx.fillStyle = '#d8c9a3';
  ctx.fillRect(1070, 58, 2, 662);
  panelTitle(ctx, 1082, 86, 'KALENDER MUSIM');
  const cal = LAYOUT.calendar;
  for (let si = 0; si < SEASONS.length; si++) {
    const season = SEASONS[si];
    const rowY = cal.y + si * cal.rowH;
    ctx.fillStyle = season.color;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(season.name[0], 1082, rowY + 17);
    for (let d = 0; d < 7; d++) {
      const day = season.firstDay + d;
      const cx = cal.x + d * (cal.cell + cal.gap);
      const isToday = day === state.day && !state.over;
      const isPast = day < state.day;
      ctx.fillStyle = isToday ? '#2e5a1a' : isPast ? '#e2d9bd' : '#fff8e7';
      rr(ctx, cx, rowY, cal.cell, cal.cell, 4);
      ctx.fill();
      ctx.fillStyle = isToday ? '#ffffff' : '#2e3a1a';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(day), cx + cal.cell / 2, rowY + 16);
      ctx.textAlign = 'left';
    }
  }
  panelTitle(ctx, 1082, 240, 'MUSIM');
  let ly = 252;
  for (const season of SEASONS) {
    ctx.fillStyle = season.color;
    ctx.fillRect(1082, ly - 9, 12, 12);
    ctx.fillStyle = '#2e3a1a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`${season.name}: hari ${season.firstDay}–${season.lastDay}`, 1100, ly + 2);
    ly += 20;
  }
  panelTitle(ctx, 1082, 348, 'RAMALAN CUACA');
  let fy = 362;
  const labels = ['Besok', 'Lusa', '3 hari lagi'];
  for (let i = 0; i < 3; i++) {
    const w = WEATHERS[state.forecast[i]];
    if (state.forecast[i] === 'cerah') drawSun(ctx, 1094, fy, 8);
    else if (state.forecast[i] === 'berawan') drawCloud(ctx, 1086, fy, 0.9, '#9fb3c8');
    else {
      drawCloud(ctx, 1086, fy - 2, 0.9, '#7f96ab');
      drawDroplet(ctx, 1092, fy + 10, 0.6, '#3f7fb5');
    }
    ctx.fillStyle = '#2e3a1a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`${labels[i]}: ${w.name}`, 1112, fy + 5);
    fy += 26;
  }
  panelTitle(ctx, 1082, 452, 'TARGET MUSIM');
  ctx.fillStyle = '#2e3a1a';
  ctx.font = '13px system-ui, sans-serif';
  const total = state.coins + harvestValue(state);
  ctx.fillText('Kumpulkan 200 koin', 1082, 470);
  ctx.fillText('sebelum hari 28 berakhir.', 1082, 488);
  ctx.fillText(`Sekarang: ${total} koin.`, 1082, 506);
  ctx.fillText(`Kurang: ${coinsToGo(state)} koin.`, 1082, 524);
  ctx.fillStyle = '#dfe9d8';
  rr(ctx, 1082, 534, 188, 16, 8);
  ctx.fill();
  ctx.fillStyle = total >= 200 ? '#7ec850' : '#e8a100';
  rr(ctx, 1082, 534, Math.max(6, 188 * Math.min(1, total / 200)), 16, 8);
  ctx.fill();
  panelTitle(ctx, 1082, 568, 'PASAR HARI INI');
  let py = 582;
  for (const id of CROP_ORDER) {
    const crop = CROPS[id];
    const price = state.prices[id];
    const mark = price > crop.basePrice ? '▲' : price < crop.basePrice ? '▼' : '•';
    ctx.fillStyle = '#2e3a1a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(crop.name, 1082, py + 10);
    ctx.fillStyle = price > crop.basePrice ? '#2e7d32' : price < crop.basePrice ? '#b03030' : '#6a7a55';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${mark} ${price}`, 1268, py + 10);
    ctx.textAlign = 'left';
    py += 24;
  }
}

/** The gardener, can in hand, standing by the well. */
function drawGardener(ctx, x, y, pouring) {
  // Legs and body.
  ctx.fillStyle = '#5b4a2f';
  ctx.fillRect(x + 8, y + 34, 7, 16);
  ctx.fillRect(x + 21, y + 34, 7, 16);
  ctx.fillStyle = '#4e9a3d';
  rr(ctx, x, y + 12, 36, 24, 8);
  ctx.fill();
  // Head with a straw hat.
  dot(ctx, x + 18, y + 6, 11, '#f2c49b');
  ctx.fillStyle = '#e8c96a';
  ctx.beginPath();
  ctx.ellipse(x + 18, y - 2, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8b45a';
  ctx.fillRect(x + 8, y - 12, 20, 10);
  // Arm out, holding the can.
  ctx.strokeStyle = '#f2c49b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + 32, y + 20);
  ctx.lineTo(x + 48, y + 26);
  ctx.stroke();
  drawCan(ctx, x + 52, y + 30, 1, pouring);
}

/** The garden beds, their crops, and the bottom strip. */
function drawGarden(ctx, state, ui) {
  ctx.fillStyle = '#8fc96a';
  ctx.fillRect(208, 58, 864, 662);
  // Soft grass tufts for texture.
  ctx.strokeStyle = '#7ab858';
  ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const gx = 216 + ((i * 137) % 840);
    const gy = 66 + ((i * 89) % 560);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - 7);
    ctx.moveTo(gx + 6, gy);
    ctx.lineTo(gx + 9, gy - 6);
    ctx.stroke();
  }
  const p = LAYOUT.plots;
  for (let r = 0; r < PLOT_ROWS; r++) {
    for (let c = 0; c < PLOT_COLS; c++) {
      const idx = r * PLOT_COLS + c;
      const plot = state.plots[idx];
      const px = p.x0 + c * (p.w + p.gapX);
      const py = p.y0 + r * (p.h + p.gapY);
      // Wooden bed frame.
      ctx.fillStyle = '#a9743f';
      rr(ctx, px - 4, py - 4, p.w + 8, p.h + 8, 10);
      ctx.fill();
      // Soil: darker when wet.
      const wet = plot.moisture / 100;
      const soilR = Math.round(138 - 50 * wet);
      const soilG = Math.round(90 - 28 * wet);
      const soilB = Math.round(51 - 16 * wet);
      ctx.fillStyle = `rgb(${soilR},${soilG},${soilB})`;
      rr(ctx, px, py, p.w, p.h, 8);
      ctx.fill();
      // Soil speckles.
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 6; i++) {
        dot(ctx, px + 14 + ((idx * 31 + i * 47) % (p.w - 28)), py + 12 + ((idx * 17 + i * 29) % (p.h - 24)), 2, 'rgba(0,0,0,0.12)');
      }
      if (plot.crop) {
        drawPlant(ctx, px + p.w / 2, py + p.h - 22, 96, plot.crop, stageOf(plot), plot.wilted);
        if (plot.wilted) {
          ctx.fillStyle = '#b03030';
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('LAYU — klik tangan', px + p.w / 2, py + 18);
          ctx.textAlign = 'left';
        } else if (isRipe(plot)) {
          ctx.fillStyle = '#fff3c4';
          rr(ctx, px + p.w / 2 - 55, py + 8, 110, 20, 10);
          ctx.fill();
          ctx.fillStyle = '#8a5a1a';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('MASAK! Panen', px + p.w / 2, py + 22);
          ctx.textAlign = 'left';
        } else if (plot.moisture <= 0) {
          drawDroplet(ctx, px + p.w - 18, py + 16, 0.9, '#ffffff');
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('HAUS', px + p.w - 18, py + 34);
          ctx.textAlign = 'left';
        }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.font = '12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('bedeng kosong', px + p.w / 2, py + p.h / 2 + 4);
        ctx.textAlign = 'left';
      }
      // Hover outline.
      if (ui.hoverPlot === idx) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        rr(ctx, px - 4, py - 4, p.w + 8, p.h + 8, 10);
        ctx.stroke();
      }
      // Fresh watering sparkle.
      if (plot.justWatered > 0) {
        ctx.fillStyle = 'rgba(127,179,213,0.8)';
        for (let i = 0; i < 3; i++) {
          dot(ctx, px + 30 + i * 50, py + 20 + (i % 2) * 14, 3, 'rgba(127,179,213,0.9)');
        }
      }
    }
  }
  // Bottom strip: gardener, well, message, end-day button.
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(208, 640, 864, 80);
  ctx.fillStyle = '#d8c9a3';
  ctx.fillRect(208, 640, 864, 2);
  drawGardener(ctx, 232, 656, state.tool === 'water');
  const well = LAYOUT.well;
  ctx.fillStyle = '#9a8a76';
  rr(ctx, well.x, well.y, well.w, well.h, 8);
  ctx.fill();
  ctx.fillStyle = '#3f7fb5';
  ctx.beginPath();
  ctx.ellipse(well.x + well.w / 2, well.y + 16, 26, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e3a1a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUMUR (R)', well.x + well.w / 2, well.y + 48);
  ctx.textAlign = 'left';
  ctx.fillStyle = state.messageKind === 'bad' ? '#b03030' : state.messageKind === 'good' ? '#2e7d32' : '#2e3a1a';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(state.message, 440, 672);
  ctx.fillStyle = '#6a7a55';
  ctx.font = '12px system-ui, sans-serif';
  const toolHint =
    state.tool === 'seed'
      ? `Benih ${CROPS[state.selectedSeed].name} dipilih — klik bedeng kosong untuk menanam.`
      : state.tool === 'water'
        ? 'Kendi dipilih — klik bedeng untuk menyiram (10 air).'
        : 'Tangan dipilih — klik tanaman masak untuk memanen.';
  ctx.fillText(toolHint, 440, 694);
  const btn = LAYOUT.endDayButton;
  ctx.fillStyle = state.over ? '#c9c2ae' : '#4e9a3d';
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.over ? 'MUSIM SELESAI' : 'AKHIRI HARI  ▶  (N)', btn.x + btn.w / 2, btn.y + 30);
  ctx.textAlign = 'left';
}

/** Floating particles (water drops, sparkles). */
function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    dot(ctx, pt.x, pt.y, pt.size, pt.color);
  }
  ctx.globalAlpha = 1;
}

/** The help overlay, toggled with ? or H. */
function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(20,40,10,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff8e7';
  rr(ctx, 340, 130, 600, 440, 16);
  ctx.fill();
  ctx.strokeStyle = '#4a7c2e';
  ctx.lineWidth = 3;
  rr(ctx, 340, 130, 600, 440, 16);
  ctx.stroke();
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Cara Bermain', 640, 175);
  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#2e3a1a';
  const lines = [
    '1. Pilih benih di rak kiri (klik, atau tombol 1–6),',
    '    lalu klik bedeng kosong untuk menanam.',
    '2. Pilih alat Siram (Q) dan klik bedeng supaya',
    '    tanah basah — tanaman hanya tumbuh bila disiram.',
    '3. Pilih alat Panen (E) dan klik tanaman yang',
    '    sudah MASAK untuk memanennya.',
    '4. Jual panen di rak kiri saat harga pasar bagus.',
    '5. Isi ulang kendi di sumur (R) — gratis.',
    '6. Akhiri hari (N): tanaman tumbuh semalam,',
    '    cuaca dan harga berubah, musim berjalan.',
    '',
    'Tanaman tumbuh 2× di musim favoritnya, pelan',
    'di musim dingin. Hujan menyiram semua bedeng.',
    'Kumpulkan 200 koin sebelum hari 28 berakhir!',
  ];
  let y = 210;
  for (const line of lines) {
    ctx.fillText(line, 370, y);
    y += 24;
  }
  ctx.fillStyle = '#6a7a55';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Klik di mana saja atau tekan H untuk menutup.', 640, 545);
  ctx.textAlign = 'left';
}

/** The end-of-season overlay with the result and a restart button. */
function drawGameOver(ctx, state) {
  ctx.fillStyle = 'rgba(20,40,10,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff8e7';
  rr(ctx, 390, 170, 500, 360, 16);
  ctx.fill();
  ctx.strokeStyle = state.won ? '#e8a100' : '#4a7c2e';
  ctx.lineWidth = 3;
  rr(ctx, 390, 170, 500, 360, 16);
  ctx.stroke();
  ctx.fillStyle = '#2e5a1a';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.won ? 'Panen Raya!' : 'Musim Berakhir', 640, 225);
  ctx.fillStyle = '#2e3a1a';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`Koin akhir: ${state.coins}  •  Target: 200`, 640, 265);
  ctx.fillText(`Ditanam: ${state.plantedTotal}  •  Disiram: ${state.wateredTotal}  •  Dipanen: ${state.harvestedTotal}`, 640, 295);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#6a7a55';
  ctx.fillText(
    state.won ? 'Kamu Master Kebun Taman Empat Musim!' : 'Belum sampai target — kebun menanti musim depan.',
    640,
    330,
  );
  const btn = LAYOUT.restartButton;
  ctx.fillStyle = '#4e9a3d';
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('MAIN LAGI', btn.x + btn.w / 2, btn.y + 33);
  ctx.textAlign = 'left';
}

/** The watering can that follows the mouse while the water tool is out. */
function drawCursorCan(ctx, ui) {
  if (ui.mouse.x < 0 || ui.tool !== 'water') return;
  drawCan(ctx, ui.mouse.x, ui.mouse.y - 6, 1, true);
  drawDroplet(ctx, ui.mouse.x + 24, ui.mouse.y + 8, 0.8, '#3f7fb5');
  drawDroplet(ctx, ui.mouse.x + 30, ui.mouse.y + 16, 0.7, '#3f7fb5');
}

/** The whole frame: background, panels, garden, overlays, cursor. */
export function drawGame(ctx, state, ui) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGarden(ctx, state, ui);
  drawLeftPanel(ctx, state, ui);
  drawRightPanel(ctx, state, ui);
  drawTopBar(ctx, state, ui);
  drawParticles(ctx, state);
  drawCursorCan(ctx, ui);
  if (ui.showHelp) drawHelp(ctx);
  else if (state.over) drawGameOver(ctx, state);
}
