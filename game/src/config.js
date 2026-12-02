// Neon Apex — every tunable number lives here, so the feel of the car and the shape of the
// horizon can be changed in one place. Units are "road units": the road is 4000 wide, one
// segment is 200 long, and speed is measured in road units per second.

export const TICK = 1 / 60;

// ---- the ribbon the world is built on ------------------------------------------------------
export const SEG = 200; // length of one road segment
export const RUMBLE = 3; // segments per rumble stripe
export const ROAD_HALF = 2000; // half the tarmac's width
export const LANES = 3;
export const DRAW = 260; // segments drawn ahead of the camera
export const FOG = 4.4; // how fast the far end dissolves into the horizon

// ---- camera --------------------------------------------------------------------------------
export const CAM_HEIGHT = 1050;
export const FOV = 100; // degrees, horizontal
export const CAM_DEPTH = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);

// ---- car -----------------------------------------------------------------------------------
export const TOP_SPEED = SEG / TICK; // 12 000 road units/s
export const PULL = TOP_SPEED / 4.2; // throttle acceleration
export const STOP = -TOP_SPEED / 1.1; // braking
export const OFFROAD_LIMIT = TOP_SPEED / 3.4;
export const STEER_RATE = 2.6;
export const PULL_OUT = 0.32; // centrifugal push, per unit of curve and speed
export const CRUISE_DRAG = -TOP_SPEED / 9;

// ---- nitro ---------------------------------------------------------------------------------
export const NITRO_TOP = 1.42; // multiplier on top speed while burning
export const NITRO_DRAIN = 0.42; // tank fraction per second
export const NITRO_REGEN = 0.09;
export const NITRO_KICK = 0.2; // tank given by one clean pass

// ---- race ----------------------------------------------------------------------------------
export const LAPS = 3;
export const PASS_GAP = 0.36; // lateral clearances under this, at speed, count as a pass
export const PASS_LOCKOUT = 0.9; // seconds before the same car can be passed again
export const COMBO_WINDOW = 2.4; // seconds a chain survives between passes
export const KMH = 0.025; // speedometer scale: road units/s -> km/h
export const GEAR_STEPS = [0, 0.16, 0.3, 0.46, 0.62, 0.78, 0.92];

// ---- traffic -------------------------------------------------------------------------------
export const TRAFFIC = 120;
export const TRAFFIC_MIN = 0.17; // fraction of TOP_SPEED
export const TRAFFIC_MAX = 0.36;
export const TRAFFIC_HALF = 0.5; // half a car, in road units / ROAD_HALF
export const CAR_LENGTH = 320;

// ---- the dusk coast palette ----------------------------------------------------------------
export const SKY = {
  top: '#100826',
  upper: '#2a1148',
  middle: '#6b1d5c',
  lower: '#d8404f',
  horizon: '#ff9450',
  glow: '#ffd9a0',
};

export const PALETTE = {
  ground: '#0e0819',
  groundAlt: '#110a1e',
  verge: '#150e26',
  vergeAlt: '#191130',
  tarmac: '#332a52',
  tarmacAlt: '#413465',
  rumbleHot: '#ff2f6e',
  rumbleDark: '#4a1230',
  lane: '#9ef7ff',
  accent: '#2ef2ff',
  hot: '#ff3d81',
  amber: '#ffb35c',
  ink: '#05030c',
  text: '#eaf6ff',
  dim: '#8b86b8',
  sea: '#160b2e',
  ridgeFar: '#2a1745',
  ridgeNear: '#170d29',
};

export const HUD = {
  speedArc: 0.62, // fraction of a full circle the speedometer sweeps
  speedMax: 320,
  panel: 'rgba(8, 4, 20, 0.62)',
  panelEdge: 'rgba(158, 247, 255, 0.22)',
};

export const FONT = {
  display: '"Impact", "Haettenschweiler", "Arial Narrow", system-ui, sans-serif',
  body: '"Segoe UI", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", "Consolas", ui-monospace, monospace',
};
