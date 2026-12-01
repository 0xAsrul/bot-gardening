// main.js — bootstrap and the frame loop.
// One clear job: start the game and redraw it every frame.

import { createGame } from './state.js';
import { drawGame, VIEW_W, VIEW_H } from './render.js';
import { bindInput } from './input.js';
import { playSfx } from './audio.js';

const canvas = document.getElementById('garden');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const state = createGame();

/** Transient UI state: mouse, hover, help overlay, and the sound hook. */
const ui = {
  mouse: { x: -1, y: -1 },
  hoverPlot: -1,
  hoverSeed: null,
  showHelp: false,
  tool: 'seed',
  sfx: (name) => playSfx(name, state.muted),
};

bindInput(canvas, state, ui);

/** Exposed for playtests: the live state, so a driver can assert on it. */
window.__garden = { state, ui };

let last = performance.now();

/** Move particles, fade watering marks, then draw the frame. */
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const plot of state.plots) {
    if (plot.justWatered > 0) plot.justWatered = Math.max(0, plot.justWatered - dt);
  }
  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    return pt.life > 0;
  });
  ui.tool = state.tool;
  drawGame(ctx, state, ui);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
