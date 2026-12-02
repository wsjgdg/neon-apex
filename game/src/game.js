// The race itself: one car, 120 others, and the numbers that decide how the lap feels.
// Everything here is pure state plus an update step — the renderer only reads it.

import {
  TOP_SPEED,
  PULL,
  STOP,
  CRUISE_DRAG,
  OFFROAD_LIMIT,
  STEER_RATE,
  PULL_OUT,
  NITRO_TOP,
  NITRO_DRAIN,
  NITRO_REGEN,
  NITRO_KICK,
  LAPS,
  PASS_GAP,
  PASS_LOCKOUT,
  COMBO_WINDOW,
  TRAFFIC,
  TRAFFIC_MIN,
  TRAFFIC_MAX,
  TRAFFIC_HALF,
  CAR_LENGTH,
  GEAR_STEPS,
} from './config.js';
import { segmentAt } from './track.js';
import { seeded } from './random.js';

const COLLIDE_GAP = 0.2; // closer than this and it is a hit, not a pass

export function createRace(track, seed) {
  const rng = seeded(seed ^ 0x5f3759df);

  const state = {
    track,
    status: 'title', // title | race | finish
    position: 0,
    speed: 0,
    playerX: 0,
    nitro: 0.5,
    burning: false,
    lap: 0,
    lapClock: 0,
    lapTime: null,
    bestLap: null,
    total: 0,
    comboTimer: 0,
    combo: 0,
    bestCombo: 0,
    passFlash: 0,
    bump: 0,
    shake: 0,
    cars: spawnTraffic(rng, track),
    lastLapAt: 0,
  };

  return state;
}

function spawnTraffic(rng, track) {
  const cars = [];
  for (let i = 0; i < TRAFFIC; i += 1) {
    cars.push({
      id: i,
      z: (track.length * (i + rng.float(-0.4, 0.4))) / TRAFFIC,
      lane: rng.float(-0.82, 0.82),
      pace: rng.float(TRAFFIC_MIN, TRAFFIC_MAX),
      tone: rng.int(0, 4),
      passedAt: -99,
      lastGap: 9,
    });
  }
  cars.sort((a, b) => a.z - b.z);
  return cars;
}

export function startRace(state) {
  state.status = 'race';
  state.position = 0;
  state.speed = TOP_SPEED * 0.35;
  state.playerX = 0;
  state.lap = 0;
  state.lapClock = 0;
  state.lapTime = null;
  state.bestLap = null;
  state.total = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.bestCombo = 0;
  state.nitro = 0.5;
}

export function speedPercent(state) {
  return state.speed / TOP_SPEED;
}

export function gearOf(state) {
  const p = speedPercent(state);
  let gear = 1;
  for (let i = 0; i < GEAR_STEPS.length; i += 1) if (p >= GEAR_STEPS[i]) gear = i + 1;
  return Math.min(6, gear);
}

export function update(state, dt, controls) {
  if (state.status !== 'race') return;

  const seg = segmentAt(state.track, state.position);
  const offRoad = Math.abs(state.playerX) > 1;

  // ---- speed ---------------------------------------------------------------------------
  const wantsNitro = controls.nitro && state.nitro > 0.02;
  state.burning = wantsNitro;
  const ceiling = TOP_SPEED * (wantsNitro ? NITRO_TOP : 1);

  if (wantsNitro) {
    state.nitro = Math.max(0, state.nitro - NITRO_DRAIN * dt);
    state.speed += PULL * 1.7 * dt;
  } else {
    state.nitro = Math.min(1, state.nitro + NITRO_REGEN * dt);
  }

  if (controls.throttle) state.speed += PULL * dt;
  else state.speed += CRUISE_DRAG * dt;

  if (controls.brake) state.speed += STOP * dt;

  if (offRoad && state.speed > OFFROAD_LIMIT) {
    // The sand bites: shed the excess quickly rather than capping it instantly.
    state.speed += (OFFROAD_LIMIT - state.speed) * Math.min(1, 6 * dt);
    state.shake = Math.min(1, state.shake + dt * 4);
  }

  state.speed = Math.max(0, Math.min(ceiling, state.speed));

  // ---- steering ------------------------------------------------------------------------
  const grip = 0.35 + 0.65 * speedPercent(state);
  state.playerX += controls.steer * STEER_RATE * grip * dt;
  // Centrifugal drift: the faster you take a corner, the harder it throws you wide.
  state.playerX -= seg.curve * PULL_OUT * speedPercent(state) * dt;

  if (offRoad) {
    // Off the tarmac the wheel fights back and the verge drags you further out.
    state.playerX += Math.sign(state.playerX) * 0.25 * dt;
  }
  state.playerX = Math.max(-1.9, Math.min(1.9, state.playerX));

  // ---- along the road ------------------------------------------------------------------
  state.position += state.speed * dt;
  state.lapClock += dt;
  state.total += dt;
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.passFlash = Math.max(0, state.passFlash - dt * 2.2);
  state.bump = Math.max(0, state.bump - dt * 3);

  if (state.position >= state.track.length) {
    state.position %= state.track.length;
    completeLap(state);
  }

  // ---- traffic -------------------------------------------------------------------------
  const playerZ = state.position;
  for (const car of state.cars) {
    car.z += TOP_SPEED * car.pace * dt;
    if (car.z >= state.track.length) car.z -= state.track.length;

    let dz = car.z - playerZ;
    if (dz > state.track.length / 2) dz -= state.track.length;
    if (dz < -state.track.length / 2) dz += state.track.length;

    const gap = Math.abs(car.lane - state.playerX);
    const closing = Math.abs(dz) < CAR_LENGTH * 0.9;

    if (closing && gap < COLLIDE_GAP && Math.abs(dz) < CAR_LENGTH * 0.5) {
      // A hit: both cars lose speed, the player gets shoved off the line.
      state.speed = Math.min(state.speed, TOP_SPEED * car.pace * 0.85);
      state.playerX += Math.sign(state.playerX - car.lane || 1) * 0.06;
      state.bump = 1;
      state.shake = 1;
      state.combo = 0;
      state.comboTimer = 0;
    } else if (
      closing &&
      gap < PASS_GAP &&
      gap >= COLLIDE_GAP &&
      state.speed > TOP_SPEED * car.pace &&
      state.lapClock - car.passedAt > PASS_LOCKOUT &&
      Math.sign(dz) !== Math.sign(car.lastGap) // crossed from ahead to behind: that is the pass
    ) {
      awardPass(state, car);
    }

    car.lastGap = dz;
  }

  // ---- combo decay ---------------------------------------------------------------------
  if (state.combo > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.comboTimer = 0;
    }
  }
}

function awardPass(state, car) {
  car.passedAt = state.lapClock;
  state.combo += 1;
  state.comboTimer = COMBO_WINDOW;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.passFlash = 1;
  // A clean pass tops the tank up; a chain of them tops it up faster.
  state.nitro = Math.min(1, state.nitro + NITRO_KICK * (1 + 0.25 * (state.combo - 1)));
}

function completeLap(state) {
  state.lapTime = state.lapClock;
  state.bestLap = state.bestLap === null ? state.lapClock : Math.min(state.bestLap, state.lapClock);
  state.lastLapAt = state.total;
  state.lap += 1;

  if (state.lap >= LAPS) {
    state.status = 'finish';
    state.lap = LAPS - 1;
  } else {
    state.lapClock = 0;
  }
}

/** Traffic that is close enough to draw, with its z in the same frame as the road. */
export function visibleCars(state, ahead) {
  const out = [];
  const len = state.track.length;
  for (const car of state.cars) {
    let dz = car.z - state.position;
    if (dz < -len / 2) dz += len;
    if (dz > len / 2) dz -= len;
    if (dz > -CAR_LENGTH && dz < ahead) out.push({ car, dz, x: car.lane });
  }
  out.sort((a, b) => b.dz - a.dz);
  return out;
}

export const TRAFFIC_HALF_WIDTH = TRAFFIC_HALF;
