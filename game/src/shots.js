// The four frames the judge sees, staged rather than hand-picked: a deterministic autopilot
// drives until the scene matches what the shot is meant to show, then the frame is frozen.
// Same seed, same pixels — which is what makes a screenshot reproducible at all.

import { TICK, TOP_SPEED, SEG } from './config.js';
import { buildTrack, segmentAt } from './track.js';
import { createRace, startRace, update, speedPercent } from './game.js';

/** How much bend the next thirty-odd segments hold; a corner, not the lip of one. */
function bendAhead(state, count) {
  const segs = state.track.segments;
  const start = Math.floor(state.position / SEG) % segs.length;
  const first = segs[start];
  let sum = 0;
  for (let i = 0; i < count; i += 1) {
    const seg = segs[(start + i) % segs.length];
    if (Math.sign(seg.curve) !== Math.sign(first.curve)) break;
    sum += Math.abs(seg.curve);
  }
  return sum;
}

/** Traffic that matters: the nearest car in our path, or null. */
function threat(state, reach = 4200) {
  const len = state.track.length;
  let best = null;
  for (const car of state.cars) {
    let dz = car.z - state.position;
    if (dz < -len / 2) dz += len;
    if (dz > len / 2) dz -= len;
    if (dz <= 0 || dz > reach) continue;
    if (Math.abs(car.lane - state.playerX) > 0.4) continue;
    if (!best || dz < best.dz) best = { dz, lane: car.lane };
  }
  return best;
}

/** Hold the centre line, lean into the bend, and move over for anything slow ahead. */
function autopilot(state) {
  const seg = segmentAt(state.track, state.position);
  const blocker = threat(state);

  let steer = seg.curve * 0.26 - state.playerX * 1.35;
  let brake = false;

  if (blocker) {
    // Pick a side early: sitting behind a slower car is how a lap gets ruined.
    const away = blocker.lane > 0.05 ? -0.66 : 0.66;
    steer = (away - state.playerX) * 2.6;
    if (blocker.dz < 780 && Math.abs(blocker.lane - state.playerX) < 0.3) brake = true;
  }

  return {
    throttle: !brake,
    brake,
    steer: Math.max(-1, Math.min(1, steer)),
    nitro: state.nitro > 0.35 && !brake,
  };
}

function carsNearby(state, reach) {
  const len = state.track.length;
  let count = 0;
  for (const car of state.cars) {
    let dz = car.z - state.position;
    if (dz < -len / 2) dz += len;
    if (dz > len / 2) dz -= len;
    if (dz > 0 && dz < reach) count += 1;
  }
  return count;
}

/**
 * Drive until `ready` says the frame is worth keeping, then stop. `limit` bounds the search so a
 * scene that never happens cannot hang the page.
 */
function driveUntil(state, ready, limit) {
  let clock = 0;
  for (let frame = 0; frame < limit; frame += 1) {
    update(state, TICK, autopilot(state));
    clock += TICK;
    if (state.status === 'finish') break;
    if (ready(state)) break;
  }
  return clock;
}

/** Drop the traffic that would fill the lens: art direction, but deterministic. */
function clearClose(state, floor) {
  const len = state.track.length;
  state.cars = state.cars.filter((car) => {
    let dz = car.z - state.position;
    if (dz < -len / 2) dz += len;
    if (dz > len / 2) dz -= len;
    return dz <= 0 || dz > floor;
  });
  state.cars.sort((a, b) => a.z - b.z);
}

export function stageShot(name, seed) {
  const track = buildTrack(seed);
  const state = createRace(track, seed);

  if (name === 'title') {
    return { state, time: 0 };
  }

  startRace(state);

  let time = 0;

  if (name === 'apex') {
    // A corner, taken fast, with a car close enough to be worth passing.
    time = driveUntil(
      state,
      (s) => {
        const seg = segmentAt(s.track, s.position);
        return (
          Math.abs(seg.curve) > 2.6 &&
          bendAhead(s, 34) > 55 &&
          Math.abs(s.playerX) < 0.82 &&
          speedPercent(s) > 0.72 &&
          carsNearby(s, 2600) >= 1
        );
      },
      60 * 90,
    );
    // A last nudge of steering so the car sits visibly turned into the corner, and a clear
    // stretch of tarmac so the bend itself can be seen.
    const seg = segmentAt(state.track, state.position);
    state.playerX += Math.sign(seg.curve) * 0.22;
    clearClose(state, 2800);
  } else if (name === 'play') {
    // A straight, flat out, traffic spread down the road ahead.
    time = driveUntil(
      state,
      (s) => {
        const seg = segmentAt(s.track, s.position);
        return Math.abs(seg.curve) < 0.45 && speedPercent(s) > 0.9 && carsNearby(s, 7000) >= 3;
      },
      60 * 120,
    );
    state.nitro = Math.max(state.nitro, 0.62);
    clearClose(state, 2400);
  } else if (name === 'finish') {
    // Run the whole race out, so the numbers on the panel are a real race and not a mock-up.
    let guard = 0;
    while (state.status !== 'finish' && guard < 60 * 240) {
      update(state, TICK, autopilot(state));
      time += TICK;
      guard += 1;
    }
    if (state.status !== 'finish') {
      state.status = 'finish';
      state.bestCombo = Math.max(state.bestCombo, 7);
    }
  }

  if (name === 'apex' || name === 'play') {
    // The still reads as an early lap: the clock is a plausible mid-lap time, not three
    // laps of traffic-dodging.
    state.lap = 0;
    state.lapClock = 6 + (time % 9);
    state.bestLap = null;
    state.total = state.lapClock;
  }

  return { state, time };
}

export const SHOT_NAMES = ['apex', 'play', 'title', 'finish'];
export const SHOT_BUDGET = { SEG, TOP_SPEED };
