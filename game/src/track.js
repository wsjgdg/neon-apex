// The circuit is one long ribbon of segments: curvature arcs, rolling dunes and the props
// beside the tarmac. It is generated from a seed and never rebuilt mid-race, so the world is
// as repeatable as the traffic that runs on it.

import { SEG, ROAD_HALF, LANES } from './config.js';
import { seeded } from './random.js';

// The shape of a lap, in sections: [segments, peak curvature]. Curvature is how hard the road
// pulls sideways per segment; the sign picks the side.
const SHAPE = [
  [70, 0], // the start straight, long enough to reach top speed
  [54, 3.4], // a right-hander taken flat
  [26, 0],
  [40, -2.4], // easy left, the sun in your eyes
  [22, 0],
  [64, -4.6], // the long coastal left: the corner to be brave in
  [30, 1.6],
  [46, 4.2], // tight right onto the ridge
  [18, 0],
  [58, -3.2], // sweeping descent
  [34, 2.6],
  [40, 0], // run to the line
  [36, -1.5],
  [44, 2.0],
  [30, 0],
];

const RAMP = 18; // segments a corner takes to wind on and off

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function hillAt(z) {
  // Two slow sine waves: dunes you can read from a long way off, no seams between segments.
  return 780 * Math.sin(z / 9200) + 360 * Math.sin(z / 3300 + 1.7);
}

export function buildTrack(seed) {
  const rng = seeded(seed);
  const segments = [];

  let z = 0;
  for (const [count, peak] of SHAPE) {
    for (let i = 0; i < count; i += 1) {
      // Ease the curvature in and out so no corner starts with a step.
      const edge = Math.min(i, count - 1 - i);
      const blend = peak === 0 ? 0 : smoothstep(Math.min(1, edge / RAMP));
      const curve = peak * blend;
      const y1 = hillAt(z);
      const y2 = hillAt(z + SEG);
      const index = segments.length;
      segments.push({
        index,
        z,
        curve,
        y1,
        y2,
        sprites: [],
        light: Math.floor(index / 3) % 2 === 0,
      });
      z += SEG;
    }
  }

  // A little kerb of dark tarmac right at the line, so the start reads as a start.
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    seg.startLine = i < 4;
  }

  dressRoadside(segments, rng);

  return {
    segments,
    length: segments.length * SEG,
    laneCenters: laneCenters(),
  };
}

function laneCenters() {
  const centers = [];
  for (let i = 0; i < LANES; i += 1) {
    centers.push(-1 + (2 * (i + 0.5)) / LANES);
  }
  return centers;
}

function dressRoadside(segments, rng) {
  const props = ['palm', 'lamp', 'billboard', 'rock', 'rock', 'sign'];
  const total = segments.length;

  for (let i = 6; i < total; i += 1) {
    const seg = segments[i];

    // Lights march down both sides on a fixed beat; that rhythm is what sells the speed.
    if (i % 12 === 0) {
      seg.sprites.push({ kind: 'lamp', at: -1.34, variant: 0 });
      seg.sprites.push({ kind: 'lamp', at: 1.34, variant: 1 });
    }

    // Palms in loose clumps, further out, with the occasional billboard between them.
    if (i % 9 === 3 && rng.chance(0.72)) {
      const side = rng.chance(0.5) ? -1 : 1;
      seg.sprites.push({
        kind: rng.chance(0.18) ? 'billboard' : 'palm',
        at: side * rng.float(1.45, 2.4),
        variant: rng.int(0, 3),
      });
    }

    if (i % 5 === 1) {
      const side = rng.chance(0.5) ? -1 : 1;
      seg.sprites.push({ kind: rng.pick(props), at: side * rng.float(1.9, 3.4), variant: rng.int(0, 3) });
    }
  }
}

/** The segment that holds a given z, wrapped into the lap. */
export function segmentAt(track, z) {
  const wrapped = ((z % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / SEG) % track.segments.length];
}

export const ROAD_HALF_UNITS = ROAD_HALF;
