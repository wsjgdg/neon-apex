// Everything the player sees. A pseudo-3D road: segments are projected one by one, painted far
// to near, and props and traffic are placed by the same projection so they sit on the tarmac
// instead of floating above it. No images, no libraries: the coast is drawn with paths.

import {
  SEG,
  RUMBLE,
  ROAD_HALF,
  DRAW,
  FOG,
  CAM_HEIGHT,
  CAM_DEPTH,
  TOP_SPEED,
  LAPS,
  KMH,
  PALETTE,
  SKY,
  HUD,
  FONT,
} from './config.js';
import { visibleCars, speedPercent, gearOf } from './game.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// projection

function project(z, y, x, width, height) {
  const scale = CAM_DEPTH / z;
  return {
    x: width / 2 + scale * x * (width / 2),
    y: height / 2 - scale * y * (height / 2),
    w: scale * ROAD_HALF * (width / 2),
    scale,
  };
}

/** Every segment ahead of the camera, already in screen space, nearest last. */
function layRoad(state, width, height) {
  const { segments } = state.track;
  const count = segments.length;
  const base = Math.floor(state.position / SEG) % count;
  const frac = (state.position % SEG) / SEG;
  const camX = state.playerX * ROAD_HALF;
  const baseSeg = segments[base];
  const camY = baseSeg.y1 + (baseSeg.y2 - baseSeg.y1) * frac + CAM_HEIGHT;

  const rows = [];
  let drift = baseSeg.curve * frac; // lateral drift of the centre line, per segment
  let offset = 0;

  for (let n = 1; n <= DRAW; n += 1) {
    const seg = segments[(base + n) % count];
    const z1 = n * SEG - frac * SEG;
    const z2 = z1 + SEG;

    const near = project(z1, seg.y1 - camY, offset - camX, width, height);
    const far = project(z2, seg.y2 - camY, offset + drift - camX, width, height);

    offset += drift;
    drift += seg.curve;

    // Too close and the quad is a wall of colour across the screen; the filler under the car
    // covers that ground anyway.
    if (near.w < 0.5) continue;

    rows.push({
      seg,
      n,
      near,
      far,
      fog: 1 - Math.exp(-FOG * ((n / DRAW) ** 2)),
      z1,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------
// colour helpers

function shade(hex, amount) {
  const v = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((v >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((v >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (v & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

function alpha(hex, a) {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

// ---------------------------------------------------------------------------------------------
// the sky and the far coast

function drawSky(ctx, width, height, time) {
  const horizon = height / 2;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, SKY.top);
  grad.addColorStop(0.32, SKY.upper);
  grad.addColorStop(0.62, SKY.middle);
  grad.addColorStop(0.86, SKY.lower);
  grad.addColorStop(1, SKY.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, horizon + 2);

  // stars, thinning out as the sky warms towards the water
  ctx.fillStyle = 'rgba(214, 236, 255, 0.75)';
  for (let i = 0; i < 90; i += 1) {
    const sx = ((i * 197.3) % width) + ((i % 7) * 3.1);
    const sy = (i * 53.7) % (horizon * 0.55);
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = twinkle * (1 - sy / (horizon * 0.7));
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // the sun, striped like a poster, sitting on the water
  const sunX = width * 0.5;
  const sunY = horizon - 104;
  const sunR = 96;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.2);
  glow.addColorStop(0, 'rgba(255, 214, 150, 0.55)');
  glow.addColorStop(0.45, 'rgba(255, 120, 90, 0.18)');
  glow.addColorStop(1, 'rgba(255, 80, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunR * 3.2, sunY - sunR * 3.2, sunR * 6.4, sunR * 6.4);

  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, TAU);
  ctx.clip();
  const disc = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  disc.addColorStop(0, '#fff3c4');
  disc.addColorStop(0.55, '#ffc268');
  disc.addColorStop(1, '#ff5f6d');
  ctx.fillStyle = disc;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);

  // the stripes cut a band out of the disc, wider as they go down
  ctx.fillStyle = SKY.middle;
  for (let i = 0; i < 11; i += 1) {
    const t = i / 11;
    const barY = sunY - sunR * 0.1 + t * sunR * 1.15;
    const barH = 1.5 + t * 7;
    ctx.fillRect(sunX - sunR, barY, sunR * 2, barH);
  }
  ctx.restore();

  // two ridges of headland, the far one hazier
  drawRidge(ctx, width, horizon, 0.55, PALETTE.ridgeFar, 0.9, 26);
  drawRidge(ctx, width, horizon, 0.85, PALETTE.ridgeNear, 1.4, 12);

  // the sea, and its broken reflections
  const seaTop = horizon - 6;
  const seaGrad = ctx.createLinearGradient(0, seaTop, 0, horizon + 40);
  seaGrad.addColorStop(0, '#2b1038');
  seaGrad.addColorStop(1, PALETTE.sea);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, seaTop, width, 46);

  ctx.fillStyle = 'rgba(255, 180, 130, 0.5)';
  for (let i = 0; i < 46; i += 1) {
    const gx = sunX - 150 + ((i * 37) % 300);
    const gy = seaTop + 4 + ((i * 11) % 26);
    const gw = 8 + ((i * 13) % 42);
    ctx.globalAlpha = 0.10 + ((i % 5) * 0.07);
    ctx.fillRect(gx, gy, gw, 1.6);
  }
  ctx.globalAlpha = 1;
}

function drawRidge(ctx, width, horizon, lift, color, amp, seed) {
  ctx.beginPath();
  ctx.moveTo(-40, horizon);
  const steps = 34;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = -40 + t * (width + 80);
    const wave =
      Math.sin(t * 7.1 + seed) * amp * 0.5 +
      Math.sin(t * 13.7 + seed * 2.3) * amp * 0.28 +
      Math.sin(t * 29.1 + seed * 0.7) * amp * 0.12;
    const height = Math.abs(wave) + 3 + lift * 10;
    ctx.lineTo(x, horizon - height * lift);
  }
  ctx.lineTo(width + 40, horizon);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// the road

function band(ctx, near, far, nearHalf, farHalf, color) {
  ctx.beginPath();
  ctx.moveTo(near.x - nearHalf, near.y);
  ctx.lineTo(near.x + nearHalf, near.y);
  ctx.lineTo(far.x + farHalf, far.y);
  ctx.lineTo(far.x - farHalf, far.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function applyFog(ctx, width, height) {
  const horizon = height / 2;
  const top = horizon - height * 0.26;
  const grad = ctx.createLinearGradient(0, top, 0, height);
  grad.addColorStop(0, alpha(SKY.horizon, 0));
  grad.addColorStop(0.24, alpha(SKY.horizon, 0.58));
  grad.addColorStop(0.4, alpha(SKY.lower, 0.34));
  grad.addColorStop(0.62, alpha(SKY.middle, 0.14));
  grad.addColorStop(1, 'rgba(14, 7, 32, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, width, height - top);
}

// ---------------------------------------------------------------------------------------------
// roadside props

const PROP_HEIGHT = { palm: 2900, lamp: 2200, billboard: 1700, rock: 700, sign: 900 };

function drawProp(ctx, kind, variant, sx, sy, kx, ky) {
  const unit = kx * 220; // a readable unit of width at this depth
  const h = (PROP_HEIGHT[kind] ?? 1200) * ky;

  if (h < 3) {
    ctx.fillStyle = alpha(PALETTE.accent, 0.25);
    ctx.fillRect(sx - 1, sy - h, 2, h);
    return;
  }

  if (kind === 'palm') {
    const lean = (variant - 1.5) * 0.12;
    ctx.strokeStyle = '#1b1330';
    ctx.lineWidth = Math.max(1.4, h * 0.05);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + h * lean, sy - h * 0.6, sx + h * lean * 2.4, sy - h);
    ctx.stroke();

    const crownX = sx + h * lean * 2.4;
    const crownY = sy - h;
    const fronds = 7;
    for (let i = 0; i < fronds; i += 1) {
      const a = -Math.PI * 0.92 + (i / (fronds - 1)) * Math.PI * 0.84;
      const len = h * (0.42 + 0.14 * Math.sin(i * 2.1 + variant));
      ctx.strokeStyle = i % 2 === 0 ? '#221840' : '#2b1e4e';
      ctx.lineWidth = Math.max(1.2, h * 0.028);
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.quadraticCurveTo(
        crownX + Math.cos(a) * len * 0.6,
        crownY + Math.sin(a) * len * 0.6 - len * 0.12,
        crownX + Math.cos(a) * len,
        crownY + Math.sin(a) * len + len * 0.26,
      );
      ctx.stroke();
    }
    return;
  }

  if (kind === 'lamp') {
    const flip = variant % 2 === 0 ? -1 : 1;
    ctx.strokeStyle = '#2a2145';
    ctx.lineWidth = Math.max(1.4, h * 0.035);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - h);
    ctx.quadraticCurveTo(sx, sy - h * 1.12, sx - flip * h * 0.34, sy - h * 1.12);
    ctx.stroke();

    const lx = sx - flip * h * 0.34;
    const ly = sy - h * 1.1;
    const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, h * 0.5);
    halo.addColorStop(0, 'rgba(255, 226, 186, 0.55)');
    halo.addColorStop(1, 'rgba(255, 190, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lx, ly, h * 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe6c2';
    ctx.beginPath();
    ctx.ellipse(lx, ly, Math.max(1, h * 0.055), Math.max(1, h * 0.035), 0, 0, TAU);
    ctx.fill();
    return;
  }

  if (kind === 'billboard') {
    const w = unit * 2.1;
    const top = sy - h;
    ctx.fillStyle = '#120c22';
    ctx.fillRect(sx - w * 0.04, top + h * 0.72, w * 0.08, h * 0.3);
    const frame = ctx.createLinearGradient(sx - w / 2, top, sx + w / 2, top + h * 0.7);
    frame.addColorStop(0, '#2b1050');
    frame.addColorStop(1, '#4a1030');
    ctx.fillStyle = frame;
    ctx.fillRect(sx - w / 2, top, w, h * 0.72);
    ctx.strokeStyle = alpha(PALETTE.accent, 0.75);
    ctx.lineWidth = Math.max(1, h * 0.02);
    ctx.strokeRect(sx - w / 2, top, w, h * 0.72);

    // three bars of "type" and a neon underline: it reads as a sign without a font
    ctx.fillStyle = alpha(PALETTE.text, 0.6);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(sx - w * 0.34, top + h * (0.12 + i * 0.16), w * (0.68 - i * 0.12), h * 0.05);
    }
    ctx.fillStyle = variant % 2 === 0 ? PALETTE.hot : PALETTE.accent;
    ctx.fillRect(sx - w * 0.34, top + h * 0.56, w * 0.5, Math.max(1, h * 0.035));
    return;
  }

  if (kind === 'sign') {
    const w = unit * 0.9;
    ctx.fillStyle = '#241a3c';
    ctx.fillRect(sx - w * 0.05, sy - h * 0.55, w * 0.1, h * 0.55);
    ctx.fillStyle = alpha(PALETTE.amber, 0.9);
    ctx.beginPath();
    ctx.moveTo(sx - w / 2, sy - h * 0.62);
    ctx.lineTo(sx + w / 2, sy - h * 0.62);
    ctx.lineTo(sx, sy - h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#241a3c';
    ctx.lineWidth = Math.max(1, h * 0.03);
    ctx.stroke();
    return;
  }

  // rock: a lumpy silhouette with a lit top edge
  ctx.fillStyle = '#1a1230';
  ctx.beginPath();
  ctx.moveTo(sx - h * 0.5, sy);
  ctx.lineTo(sx - h * 0.34, sy - h * 0.55);
  ctx.lineTo(sx - h * 0.08, sy - h * 0.8);
  ctx.lineTo(sx + h * 0.22, sy - h * 0.66);
  ctx.lineTo(sx + h * 0.46, sy - h * 0.24);
  ctx.lineTo(sx + h * 0.4, sy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = alpha(SKY.horizon, 0.28);
  ctx.lineWidth = Math.max(0.8, h * 0.02);
  ctx.stroke();
}

// ---------------------------------------------------------------------------------------------
// cars

const CAR_TONES = [
  ['#2ef2ff', '#0a4a58'],
  ['#ff3d81', '#4a1030'],
  ['#ffb35c', '#4d2a10'],
  ['#a06bff', '#2a1450'],
  ['#5eff9b', '#0c3a24'],
];

function drawTrafficCar(ctx, sx, sy, kx, tone, dusk) {
  const w = 880 * kx;
  const h = 640 * kx;
  if (w < 3) return;
  const [bright, dark] = CAR_TONES[tone % CAR_TONES.length];

  ctx.globalAlpha = dusk;

  // shadow on the tarmac, so the car belongs to the road
  ctx.fillStyle = 'rgba(4, 2, 10, 0.55)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, w * 0.56, Math.max(1, h * 0.09), 0, 0, TAU);
  ctx.fill();

  // tyres just visible past the body
  const tyreW = w * 0.1;
  const tyreH = h * 0.2;
  ctx.fillStyle = '#07040d';
  ctx.fillRect(sx - w * 0.53, sy - tyreH, tyreW, tyreH);
  ctx.fillRect(sx + w * 0.53 - tyreW, sy - tyreH, tyreW, tyreH);

  // lower body
  const body = ctx.createLinearGradient(0, sy - h * 0.7, 0, sy);
  body.addColorStop(0, shade(dark, 30));
  body.addColorStop(0.55, dark);
  body.addColorStop(1, '#07040e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.5, sy - h * 0.06);
  ctx.lineTo(sx - w * 0.46, sy - h * 0.42);
  ctx.lineTo(sx + w * 0.46, sy - h * 0.42);
  ctx.lineTo(sx + w * 0.5, sy - h * 0.06);
  ctx.closePath();
  ctx.fill();

  // cabin, tapering in towards the roof
  const cabin = ctx.createLinearGradient(0, sy - h, 0, sy - h * 0.4);
  cabin.addColorStop(0, shade(dark, 18));
  cabin.addColorStop(1, shade(dark, -6));
  ctx.fillStyle = cabin;
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.36, sy - h * 0.42);
  ctx.lineTo(sx - w * 0.28, sy - h * 0.82);
  ctx.lineTo(sx + w * 0.28, sy - h * 0.82);
  ctx.lineTo(sx + w * 0.36, sy - h * 0.42);
  ctx.closePath();
  ctx.fill();

  // rear screen
  if (w > 10) {
    ctx.fillStyle = 'rgba(9, 6, 20, 0.92)';
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.28, sy - h * 0.46);
    ctx.lineTo(sx - w * 0.22, sy - h * 0.78);
    ctx.lineTo(sx + w * 0.22, sy - h * 0.78);
    ctx.lineTo(sx + w * 0.28, sy - h * 0.46);
    ctx.closePath();
    ctx.fill();
  }

  // roof edge catching the sky
  if (w > 70) {
    ctx.fillStyle = 'rgba(220, 232, 255, 0.07)';
    ctx.fillRect(sx - w * 0.24, sy - h * 0.823, w * 0.48, Math.max(0.6, h * 0.008));
  }

  // tail lights
  if (w > 6) {
    const lw = w * 0.26;
    const lh = Math.max(1.2, h * 0.09);
    ctx.shadowColor = bright;
    ctx.shadowBlur = Math.min(12, w * 0.25);
    ctx.fillStyle = bright;
    roundRect(ctx, sx - w * 0.44, sy - h * 0.34, lw, lh, lh * 0.45);
    ctx.fill();
    roundRect(ctx, sx + w * 0.44 - lw, sy - h * 0.34, lw, lh, lh * 0.45);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // bumper shadow
  ctx.fillStyle = 'rgba(5, 3, 12, 0.8)';
  ctx.fillRect(sx - w * 0.48, sy - h * 0.12, w * 0.96, Math.max(1, h * 0.07));

  ctx.globalAlpha = 1;
}

function drawPlayerCar(ctx, cx, baseY, tilt, state) {
  const w = 296;
  const h = 150;
  const roll = tilt * 0.02;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(roll);

  // contact shadow
  const shadow = ctx.createRadialGradient(0, 2, 10, 0, 2, w * 0.62);
  shadow.addColorStop(0, 'rgba(3, 2, 8, 0.8)');
  shadow.addColorStop(1, 'rgba(3, 2, 8, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, 2, w * 0.62, h * 0.18, 0, 0, TAU);
  ctx.fill();

  // tyres
  ctx.fillStyle = '#08050f';
  roundRect(ctx, -w * 0.51, -h * 0.34, w * 0.11, h * 0.34, 4);
  ctx.fill();
  roundRect(ctx, w * 0.4, -h * 0.34, w * 0.11, h * 0.34, 4);
  ctx.fill();

  // diffuser
  ctx.fillStyle = '#0a0514';
  roundRect(ctx, -w * 0.42, -h * 0.17, w * 0.84, h * 0.16, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(158, 247, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * w * 0.11, -h * 0.02);
    ctx.lineTo(i * w * 0.11, -h * 0.15);
    ctx.stroke();
  }

  // body: one clean trapezoid, wide at the arches
  const body = ctx.createLinearGradient(0, -h * 0.7, 0, 0);
  body.addColorStop(0, '#8d76ff');
  body.addColorStop(0.3, '#5a3ce0');
  body.addColorStop(0.68, '#2c1a7a');
  body.addColorStop(1, '#140c30');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.04);
  ctx.lineTo(-w * 0.5, -h * 0.4);
  ctx.quadraticCurveTo(-w * 0.49, -h * 0.63, -w * 0.36, -h * 0.67);
  ctx.lineTo(w * 0.36, -h * 0.67);
  ctx.quadraticCurveTo(w * 0.49, -h * 0.63, w * 0.5, -h * 0.4);
  ctx.lineTo(w * 0.5, -h * 0.04);
  ctx.closePath();
  ctx.fill();

  // rear screen: dark glass, a sliver of sky across its top
  const glass = ctx.createLinearGradient(0, -h * 0.96, 0, -h * 0.66);
  glass.addColorStop(0, 'rgba(150, 240, 255, 0.9)');
  glass.addColorStop(0.18, 'rgba(34, 66, 120, 0.96)');
  glass.addColorStop(1, 'rgba(10, 6, 22, 0.98)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.66);
  ctx.lineTo(w * 0.3, -h * 0.66);
  ctx.quadraticCurveTo(w * 0.26, -h * 0.93, w * 0.2, -h * 0.955);
  ctx.lineTo(-w * 0.2, -h * 0.955);
  ctx.quadraticCurveTo(-w * 0.26, -h * 0.93, -w * 0.3, -h * 0.66);
  ctx.closePath();
  ctx.fill();

  // the roof line, a highlight rather than a separate piece
  ctx.strokeStyle = 'rgba(206, 222, 255, 0.5)';
  ctx.lineWidth = Math.max(1, h * 0.012);
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * 0.955);
  ctx.lineTo(w * 0.2, -h * 0.955);
  ctx.stroke();

  // ducktail lip along the rear deck: a spoiler that cannot float away
  const lip = ctx.createLinearGradient(-w * 0.36, 0, w * 0.36, 0);
  lip.addColorStop(0, '#2a1860');
  lip.addColorStop(0.5, '#8f76ff');
  lip.addColorStop(1, '#2a1860');
  ctx.fillStyle = lip;
  roundRect(ctx, -w * 0.36, -h * 0.695, w * 0.72, h * 0.05, 2);
  ctx.fill();

  // tail lights: two lamps, not one bar
  const hot = state.burning ? 1 : 0.62;
  ctx.shadowColor = PALETTE.hot;
  ctx.shadowBlur = 22 * hot;
  ctx.fillStyle = state.burning ? '#ffa8c8' : PALETTE.hot;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.44, -h * 0.44);
    ctx.lineTo(side * w * 0.2, -h * 0.46);
    ctx.lineTo(side * w * 0.2, -h * 0.36);
    ctx.lineTo(side * w * 0.44, -h * 0.34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // a thin light bar between them, and the plate below
  ctx.fillStyle = state.burning ? 'rgba(255, 180, 210, 0.9)' : 'rgba(255, 120, 170, 0.55)';
  ctx.fillRect(-w * 0.19, -h * 0.415, w * 0.38, Math.max(1, h * 0.018));

  ctx.fillStyle = 'rgba(234, 246, 255, 0.14)';
  roundRect(ctx, -w * 0.1, -h * 0.28, w * 0.2, h * 0.06, 2);
  ctx.fill();

  // exhausts, and the only glow on the ground
  const glowStrength = state.burning ? 0.35 : 0.1;
  for (const side of [-1, 1]) {
    const ex = side * w * 0.17;
    const halo = ctx.createRadialGradient(ex, -h * 0.07, 0, ex, -h * 0.07, w * 0.1);
    halo.addColorStop(0, `rgba(255, 214, 150, ${glowStrength})`);
    halo.addColorStop(1, 'rgba(255, 120, 90, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(ex, -h * 0.07, w * 0.1, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------
// speed lines while the nitro burns

function drawSpeedLines(ctx, width, height, intensity, time) {
  if (intensity <= 0.05) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cx = width / 2;
  const cy = height * 0.58;
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * TAU + time * 0.08;
    const inner = 330 + 40 * Math.sin(i * 2.7 + time * 2);
    const outer = inner + (120 + 90 * intensity) * (i % 2 === 0 ? 1 : 0.6);
    ctx.strokeStyle = `rgba(180, 240, 255, ${0.02 + 0.05 * intensity})`;
    ctx.lineWidth = 1 + (i % 3) * 0.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner * 0.5);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// HUD

function timeText(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function drawHud(ctx, state, width, height) {
  const racing = state.status !== 'finish';
  const pct = Math.min(1, speedPercent(state));

  // ---- lap / time block, top left
  ctx.save();
  ctx.fillStyle = HUD.panel;
  roundRect(ctx, 28, 26, 232, 104, 14);
  ctx.fill();
  ctx.strokeStyle = HUD.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 11px ${FONT.body}`;
  ctx.letterSpacing = '2px';
  ctx.fillText('LAP', 48, 54);
  ctx.fillText('TIME', 48, 96);

  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 26px ${FONT.mono}`;
  ctx.letterSpacing = '0px';
  ctx.fillText(`${Math.min(state.lap + 1, LAPS)}/${LAPS}`, 96, 58);

  ctx.font = `600 19px ${FONT.mono}`;
  ctx.fillStyle = state.status === 'finish' ? PALETTE.amber : PALETTE.text;
  ctx.fillText(timeText(state.lapClock), 96, 100);

  ctx.font = `600 12px ${FONT.mono}`;
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(`BEST ${timeText(state.bestLap)}`, 48, 120);
  ctx.restore();

  if (racing) drawSpeedometer(ctx, state, width);

  // ---- nitro tank, bottom
  const tankW = 300;
  const tankX = width / 2 - tankW / 2;
  const tankY = height - 46;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 3, 16, 0.6)';
  roundRect(ctx, tankX - 2, tankY - 2, tankW + 4, 15, 8);
  ctx.fill();
  ctx.strokeStyle = state.burning ? alpha(PALETTE.amber, 0.9) : 'rgba(158, 247, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const fill = ctx.createLinearGradient(tankX, 0, tankX + tankW, 0);
  fill.addColorStop(0, PALETTE.accent);
  fill.addColorStop(1, ['#8ef9ff', PALETTE.lane][1]);
  ctx.fillStyle = fill;
  if (state.nitro > 0.005) {
    ctx.shadowColor = PALETTE.accent;
    ctx.shadowBlur = state.burning ? 18 : 6;
    roundRect(ctx, tankX, tankY, tankW * state.nitro, 11, 6);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 9px ${FONT.body}`;
  ctx.letterSpacing = '2.5px';
  ctx.textAlign = 'center';
  ctx.fillText('NITRO', width / 2, tankY - 8);
  ctx.textAlign = 'left';
  ctx.restore();

  // ---- the chain counter
  if (state.combo > 1) {
    const pop = Math.min(1, state.comboTimer / 0.35);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.65 * pop;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hot;
    ctx.shadowColor = PALETTE.hot;
    ctx.shadowBlur = 24;
    ctx.font = `700 60px ${FONT.display}`;
    ctx.fillText(`x${state.combo}`, width - 122, 268);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 11px ${FONT.body}`;
    ctx.letterSpacing = '3px';
    ctx.fillText('CHAIN', width - 122, 288);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // ---- the pass flash
  if (state.passFlash > 0.02) {
    ctx.save();
    ctx.globalAlpha = state.passFlash * 0.5;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `600 13px ${FONT.body}`;
    ctx.letterSpacing = '5px';
    ctx.fillText('NITRO +', width / 2, height - 96);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // edge vignette, keeps the eye on the road
  const vig = ctx.createRadialGradient(width / 2, height * 0.52, height * 0.3, width / 2, height * 0.52, height * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 1, 8, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

function drawSpeedometer(ctx, state, width) {
  const pct = Math.min(1, speedPercent(state));
  const cx = width - 122;
  const cy = 132;
  const r = 78;
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 22, 0, TAU);
  ctx.fillStyle = 'rgba(6, 3, 16, 0.55)';
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(158, 247, 255, 0.14)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, start + sweep);
  ctx.stroke();

  const grad = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
  grad.addColorStop(0, PALETTE.accent);
  grad.addColorStop(0.6, PALETTE.lane);
  grad.addColorStop(1, PALETTE.hot);
  ctx.strokeStyle = grad;
  ctx.shadowColor = PALETTE.accent;
  ctx.shadowBlur = state.burning ? 22 : 10;
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, start + sweep * pct);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // tick marks every 40 km/h
  ctx.strokeStyle = 'rgba(234, 246, 255, 0.28)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 8; i += 1) {
    const a = start + (sweep * i) / 8;
    const inner = r - 13;
    const outer = r - 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }

  const kmh = Math.round(state.speed * KMH);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 44px ${FONT.mono}`;
  ctx.fillText(String(kmh), cx, cy + 12);

  ctx.fillStyle = PALETTE.dim;
  ctx.font = `600 10px ${FONT.body}`;
  ctx.letterSpacing = '3px';
  ctx.fillText('KM/H', cx, cy + 32);

  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 12px ${FONT.mono}`;
  ctx.fillText(`GEAR ${gearOf(state)}`, cx, cy + 52);
  ctx.textAlign = 'left';
  ctx.restore();

}

// ---------------------------------------------------------------------------------------------
// screens

function drawTitle(ctx, state, width, height, time) {
  // Scrim so the type sits on something, heaviest at the bottom.
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(6, 3, 16, 0.72)');
  scrim.addColorStop(0.45, 'rgba(6, 3, 16, 0.28)');
  scrim.addColorStop(1, 'rgba(6, 3, 16, 0.9)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'center';

  // the title: three passes for a cheap neon bloom
  const titleY = height * 0.36;
  ctx.font = `700 116px ${FONT.display}`;
  ctx.letterSpacing = '10px';
  ctx.fillStyle = alpha(PALETTE.hot, 0.5);
  ctx.shadowColor = PALETTE.hot;
  ctx.shadowBlur = 46;
  ctx.fillText('NEON', width / 2, titleY);
  ctx.fillText('APEX', width / 2, titleY + 104);
  ctx.shadowBlur = 0;

  const fill = ctx.createLinearGradient(0, titleY - 90, 0, titleY + 130);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.5, '#ffe3f0');
  fill.addColorStop(1, '#9ef7ff');
  ctx.fillStyle = fill;
  ctx.fillText('NEON', width / 2, titleY);
  ctx.fillText('APEX', width / 2, titleY + 104);

  // underline
  ctx.fillStyle = alpha(PALETTE.accent, 0.85);
  ctx.fillRect(width / 2 - 120, titleY + 132, 240, 2);

  ctx.letterSpacing = '6px';
  ctx.font = `600 13px ${FONT.body}`;
  ctx.fillStyle = PALETTE.text;
  ctx.globalAlpha = 0.85;
  ctx.fillText('COASTAL CIRCUIT · 3 LAPS · DUSK', width / 2, titleY + 168);
  ctx.globalAlpha = 1;

  // control strip
  const rows = [
    ['↑ / W', 'THROTTLE'],
    ['← →', 'STEER  (A / D)'],
    ['↓ / S', 'BRAKE'],
    ['SHIFT', 'NITRO — charge it on close passes'],
  ];
  const boxW = 540;
  const boxX = width / 2 - boxW / 2;
  const boxY = height - 236;
  ctx.fillStyle = 'rgba(6, 3, 16, 0.55)';
  roundRect(ctx, boxX, boxY, boxW, 150, 16);
  ctx.fill();
  ctx.strokeStyle = HUD.panelEdge;
  ctx.stroke();

  ctx.textAlign = 'left';
  for (let i = 0; i < rows.length; i += 1) {
    const y = boxY + 34 + i * 33;
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 13px ${FONT.mono}`;
    ctx.fillText(rows[i][0], boxX + 34, y);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `500 11px ${FONT.body}`;
    ctx.letterSpacing = '2px';
    ctx.fillText(rows[i][1], boxX + 176, y);
    ctx.letterSpacing = '0px';
  }

  // blinking start line
  const blink = 0.55 + 0.45 * Math.sin(time * 4);
  ctx.textAlign = 'center';
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.hot;
  ctx.font = `700 16px ${FONT.body}`;
  ctx.letterSpacing = '5px';
  ctx.fillText('PRESS ENTER TO RACE', width / 2, height - 42);
  ctx.globalAlpha = 1;
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
}

function drawFinish(ctx, state, width, height, time) {
  // Dim the world, then a single panel. The speed readout is gone on purpose: it is noise
  // under a number nobody is reading any more.
  ctx.fillStyle = 'rgba(4, 2, 12, 0.62)';
  ctx.fillRect(0, 0, width, height);

  const w = 520;
  const h = 330;
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;

  ctx.save();
  ctx.shadowColor = alpha(PALETTE.accent, 0.5);
  ctx.shadowBlur = 40;
  ctx.fillStyle = 'rgba(10, 6, 24, 0.92)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = alpha(PALETTE.accent, 0.5);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 34px ${FONT.display}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('FINISH', width / 2, y + 62);

  ctx.fillStyle = alpha(PALETTE.hot, 0.9);
  ctx.fillRect(width / 2 - 60, y + 78, 120, 2);

  const rows = [
    ['TOTAL', timeText(state.total)],
    ['BEST LAP', timeText(state.bestLap)],
    ['BEST CHAIN', `x${state.bestCombo}`],
    ['LAPS', String(LAPS)],
  ];
  ctx.letterSpacing = '0px';
  for (let i = 0; i < rows.length; i += 1) {
    const ry = y + 118 + i * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `600 12px ${FONT.body}`;
    ctx.letterSpacing = '2px';
    ctx.fillText(rows[i][0], x + 64, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = i === 0 ? PALETTE.amber : PALETTE.text;
    ctx.font = `600 22px ${FONT.mono}`;
    ctx.letterSpacing = '0px';
    ctx.fillText(rows[i][1], x + w - 64, ry);
  }

  const blink = 0.5 + 0.5 * Math.sin(time * 4.4);
  ctx.textAlign = 'center';
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `700 15px ${FONT.body}`;
  ctx.letterSpacing = '5px';
  ctx.fillText('PRESS ENTER TO RUN IT AGAIN', width / 2, y + h - 28);
  ctx.globalAlpha = 1;
  ctx.letterSpacing = '0px';
  ctx.restore();
  ctx.textAlign = 'left';
}

// ---------------------------------------------------------------------------------------------
// frame

export function drawFrame(ctx, state, width, height, time) {
  ctx.clearRect(0, 0, width, height);
  drawSky(ctx, width, height, time);

  const rows = layRoad(state, width, height);

  // Painter's order: the farthest row first, so nearer tarmac covers it.
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    drawRoadSegment(ctx, rows[i]);
  }

  // cars, drawn between the road and the props so a palm can overlap a car behind it
  const onTitle = state.status === 'title';
  const cars = onTitle ? [] : visibleCars(state, DRAW * SEG);
  const len = state.track.length;
  const bySegment = new Map();
  for (const item of cars) {
    const z = (((state.position + item.dz) % len) + len) % len;
    const idx = Math.floor(z / SEG);
    if (!bySegment.has(idx)) bySegment.set(idx, []);
    bySegment.get(idx).push(item);
  }

  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i];
    const kx = row.near.scale * (width / 2);
    const ky = row.near.scale * (height / 2);

    const carsHere = bySegment.get(row.seg.index);
    if (carsHere) {
      for (const item of carsHere) {
        const t = Math.max(0, Math.min(1, (item.dz - row.z1) / SEG));
        const sx = row.near.x + (row.far.x - row.near.x) * t + item.x * ROAD_HALF * kx;
        const sy = row.near.y + (row.far.y - row.near.y) * t;
        if (sx < -400 || sx > width + 400 || sy > height + 40) continue;
        if (item.dz < 1150) continue; // at arm's length it is a wall of pixels

        drawTrafficCar(ctx, sx, sy, kx, item.car.tone, 1 - row.fog * 0.75);
      }
    }

    for (const prop of row.seg.sprites) {
      const sx = row.near.x + prop.at * ROAD_HALF * kx;
      if (sx < -260 || sx > width + 260) continue;
      if (row.near.y > height + 120) continue;
      drawProp(ctx, prop.kind, prop.variant, sx, row.near.y, kx, ky);
    }
  }

  applyFog(ctx, width, height);

  // the player's car, camera-locked at the centre of the frame
  if (!onTitle) {
    const tilt = state.playerX * 0.6;
    drawPlayerCar(ctx, width / 2, height - 96, tilt, state);
  }

  drawSpeedLines(ctx, width, height, state.burning ? 1 : Math.max(0, speedPercent(state) - 0.92) * 6, time);

  if (state.status === 'title') {
    drawTitle(ctx, state, width, height, time);
  } else {
    drawHud(ctx, state, width, height);
    if (state.status === 'finish') drawFinish(ctx, state, width, height, time);
  }
}

function drawRoadSegment(ctx, row) {
  const { seg, near, far } = row;
  const lit = seg.light;

  band(ctx, near, far, near.w * 1.6, far.w * 1.6, lit ? PALETTE.ground : PALETTE.groundAlt);
  band(ctx, near, far, near.w * 1.3, far.w * 1.3, lit ? PALETTE.verge : PALETTE.vergeAlt);
  band(ctx, near, far, near.w * 1.08, far.w * 1.08, lit ? PALETTE.vergeAlt : PALETTE.verge);

  const rumble = Math.floor(seg.index / RUMBLE) % 2 === 0 ? PALETTE.rumbleHot : PALETTE.rumbleDark;
  band(ctx, near, far, near.w, far.w, rumble);
  band(ctx, near, far, near.w * 0.93, far.w * 0.93, lit ? PALETTE.tarmac : PALETTE.tarmacAlt);

  if (lit && near.w > 3) {
    ctx.fillStyle = alpha(PALETTE.lane, 0.34);
    for (const lane of [-1 / 3, 1 / 3]) {
      const nx = near.x + near.w * lane;
      const fx = far.x + far.w * lane;
      const nh = Math.max(1, near.w * 0.011);
      const fh = Math.max(0.5, far.w * 0.011);
      ctx.beginPath();
      ctx.moveTo(nx - nh, near.y);
      ctx.lineTo(nx + nh, near.y);
      ctx.lineTo(fx + fh, far.y);
      ctx.lineTo(fx - fh, far.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (seg.startLine && near.w > 8) {
    const cells = 12;
    for (let i = 0; i < cells; i += 1) {
      if (i % 2 === 0) continue;
      const left1 = near.x - near.w + (2 * near.w * i) / cells;
      const left2 = near.x - near.w + (2 * near.w * (i + 1)) / cells;
      const right1 = far.x - far.w + (2 * far.w * i) / cells;
      const right2 = far.x - far.w + (2 * far.w * (i + 1)) / cells;
      ctx.fillStyle = 'rgba(234, 246, 255, 0.75)';
      ctx.beginPath();
      ctx.moveTo(left1, near.y);
      ctx.lineTo(left2, near.y);
      ctx.lineTo(right2, far.y);
      ctx.lineTo(right1, far.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}
