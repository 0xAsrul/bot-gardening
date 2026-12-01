// input.js — mouse and keyboard play.
// One clear job: turn clicks and keys into state calls. Drawing lives in render.js.

import { CROP_ORDER } from './crops.js';
import {
  plotAt,
  seedRowAt,
  toolAt,
  hitSell,
  hitEndDay,
  hitWell,
  hitMute,
  hitHelp,
  hitRestart,
} from './render.js';
import {
  plantSeed,
  waterPlot,
  harvestPlot,
  buySeed,
  sellHarvest,
  refillWater,
  endDay,
  createGame,
} from './state.js';

/** Canvas pixels from a mouse event (the canvas is scaled by CSS). */
function toCanvas(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

/** Show a result note and play its sound. */
function applyResult(state, ui, result) {
  state.message = result.text;
  state.messageKind = result.ok ? 'info' : 'bad';
  if (result.sfx) ui.sfx(result.sfx);
  else if (!result.ok) ui.sfx('error');
}

/** One click at canvas coordinates: buttons first, then seeds, then plots. */
function handleClick(canvas, state, ui, x, y) {
  ui.mouse.x = x;
  ui.mouse.y = y;
  if (ui.showHelp) {
    ui.showHelp = false;
    return;
  }
  if (state.over) {
    if (hitRestart(x, y)) {
      const fresh = createGame();
      Object.assign(state, fresh);
      ui.sfx('click');
    }
    return;
  }
  if (hitMute(x, y)) {
    state.muted = !state.muted;
    ui.sfx('click');
    return;
  }
  if (hitHelp(x, y)) {
    ui.showHelp = true;
    ui.sfx('click');
    return;
  }
  if (hitWell(x, y)) {
    applyResult(state, ui, refillWater(state));
    return;
  }
  if (hitEndDay(x, y)) {
    applyResult(state, ui, endDay(state));
    return;
  }
  if (hitSell(x, y)) {
    applyResult(state, ui, sellHarvest(state));
    return;
  }
  const tool = toolAt(x, y);
  if (tool !== null) {
    state.tool = tool;
    ui.sfx('click');
    return;
  }
  const seed = seedRowAt(x, y);
  if (seed !== null) {
    // Clicking a seed row selects it; clicking the selected row again buys one more seed.
    if (state.selectedSeed === seed && state.tool === 'seed') {
      applyResult(state, ui, buySeed(state, seed));
      return;
    }
    state.selectedSeed = seed;
    state.tool = 'seed';
    ui.sfx('click');
    return;
  }
  const plot = plotAt(x, y);
  if (plot >= 0) {
    if (state.tool === 'seed') applyResult(state, ui, plantSeed(state, plot));
    else if (state.tool === 'water') {
      const result = waterPlot(state, plot);
      applyResult(state, ui, result);
      if (result.ok) spawnWaterDrops(state, plot);
    } else applyResult(state, ui, harvestPlot(state, plot));
  }
}

/** A burst of blue droplets over the watered plot. */
function spawnWaterDrops(state, plot) {
  const cols = 5;
  const c = plot % cols;
  const r = Math.floor(plot / cols);
  const px = 228 + c * (158 + 10) + 79;
  const py = 78 + r * (128 + 12) + 40;
  for (let i = 0; i < 10; i++) {
    state.particles.push({
      x: px + (Math.random() - 0.5) * 90,
      y: py - 20 - Math.random() * 30,
      vx: (Math.random() - 0.5) * 20,
      vy: 40 + Math.random() * 40,
      life: 0.7,
      maxLife: 0.7,
      size: 2 + Math.random() * 2,
      color: '#7fb3d5',
    });
  }
}

/** Keyboard shortcuts: 1-6 seeds, Q water, E harvest, N end day, R refill, M mute, H help. */
function handleKey(state, ui, event) {
  if (event.key >= '1' && event.key <= '6') {
    const id = CROP_ORDER[Number(event.key) - 1];
    state.selectedSeed = id;
    state.tool = 'seed';
    state.message = `${id} dipilih — klik bedeng kosong untuk menanam.`;
    ui.sfx('click');
    return;
  }
  const key = event.key.toLowerCase();
  if (key === 'q') {
    state.tool = 'water';
    state.message = 'Kendi dipilih — klik bedeng untuk menyiram.';
    ui.sfx('click');
  } else if (key === 'e') {
    state.tool = 'hand';
    state.message = 'Tangan dipilih — klik tanaman masak untuk memanen.';
    ui.sfx('click');
  } else if (key === 'n') {
    applyResult(state, ui, endDay(state));
  } else if (key === 'r') {
    applyResult(state, ui, refillWater(state));
  } else if (key === 'm') {
    state.muted = !state.muted;
  } else if (key === 'h' || key === '?') {
    ui.showHelp = !ui.showHelp;
    ui.sfx('click');
  }
}

/** Wire the canvas and keyboard to the game. `ui` carries mouse, sfx and help state. */
export function bindInput(canvas, state, ui) {
  canvas.addEventListener('click', (event) => {
    const p = toCanvas(canvas, event);
    handleClick(canvas, state, ui, p.x, p.y);
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(canvas, event);
    ui.mouse.x = p.x;
    ui.mouse.y = p.y;
    ui.hoverPlot = plotAt(p.x, p.y);
    ui.hoverSeed = seedRowAt(p.x, p.y);
  });
  canvas.addEventListener('mouseleave', () => {
    ui.mouse.x = -1;
    ui.mouse.y = -1;
    ui.hoverPlot = -1;
    ui.hoverSeed = null;
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === ' ' || event.key.startsWith('Arrow')) event.preventDefault();
    handleKey(state, ui, event);
  });
}
