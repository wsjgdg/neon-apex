// Bootstrap: one canvas, a fixed-step loop, and the screenshot mode that takes over the frame
// instead of the keyboard.

import { TICK } from './config.js';
import { buildTrack } from './track.js';
import { createRace, startRace, update } from './game.js';
import { attachKeyboard, keyboard } from './input.js';
import { drawFrame } from './render.js';
import { stageShot } from './shots.js';
import { hashSeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = params.has('seed') ? Math.max(1, Number(params.get('seed')) | 0) : hashSeed(String(Date.now()));

let width = 1280;
let height = 720;
let dpr = 1;

function fit() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  width = Math.max(320, Math.round(rect.width || window.innerWidth));
  height = Math.max(240, Math.round(rect.height || window.innerHeight));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

fit();
window.addEventListener('resize', () => {
  fit();
  if (shot) renderShot();
});

const track = buildTrack(seed);
const race = createRace(track, seed);

const controller = keyboard();
attachKeyboard(window);

// ---- screenshot mode ------------------------------------------------------------------------
let shotClock = 0;

function renderShot() {
  const staged = stageShot(shot, seed);
  // The staged state is a fresh race; copy it over the live one so the loop draws the same world.
  Object.assign(race, staged.state);
  race.track = track;
  shotClock = staged.time;
  drawFrame(ctx, race, width, height, shotClock);
  status.textContent = `SHOT ${shot} ready seed ${seed}`;
}

if (shot) {
  renderShot();
  // A second pass after fonts settle, still deterministic.
  requestAnimationFrame(() => {
    drawFrame(ctx, race, width, height, shotClock);
    status.textContent = `SHOT ${shot} ready seed ${seed}`;
  });
}

// ---- the race -------------------------------------------------------------------------------
let accumulator = 0;
let clock = 0;
let last = 0;

function begin() {
  if (race.status === 'title') startRace(race);
  else if (race.status === 'finish') {
    startRace(race);
    race.status = 'race';
  }
}

window.addEventListener('keydown', (event) => {
  if (event.code === 'Enter' || event.code === 'Space') begin();
});
canvas.addEventListener('pointerdown', begin);

function frame(now) {
  if (shot) return; // a staged frame is a still: no loop, nothing to update
  const delta = last === 0 ? TICK : Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += delta;
  accumulator += delta;

  while (accumulator >= TICK) {
    update(race, TICK, controller.drive());
    accumulator -= TICK;
  }

  drawFrame(ctx, race, width, height, clock);
  requestAnimationFrame(frame);
}

if (!shot) {
  if (race.status === 'title') status.textContent = 'NEON APEX — press Enter to race';
  requestAnimationFrame(frame);
}

window.__neonApex = { race, track, seed, stageShot };
