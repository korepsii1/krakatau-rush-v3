// Track definitions — compact control-point loops, sampled into dense centrelines
// with Catmull-Rom. Widths vary per segment so the hero track has a narrow lava
// ridge, a hairpin + chicane, and a rhythmic geyser braking zone.
import { clamp } from './random.js';

export const TRACKS = [
  {
    id: 'krakatau', name: 'Krakatau Ring', laps: 3,
    desc: 'Lava ridge, hairpin chicane, geyser braking zone',
    // [x, y] control points, world units (~1px = 1 unit at zoom 1)
    pts: [[0,-520],[330,-480],[520,-260],[470,60],[300,180],[330,430],[60,520],[-260,470],[-480,300],[-520,-40],[-380,-330],[-180,-430]],
    width: 150,
    ridge: { from: 0.30, to: 0.44, width: 92 },   // narrow lava ridge, lava both sides
    hairpinAt: 0.58, chicaneAt: 0.66,
    geyser: { at: 0.72, period: 4.0, radius: 90, push: 260 },
    lavaPools: [[640,-120],[ -620,180],[120,640],[-140,-640]],
    ground: '#1a0f14',
  },
  {
    id: 'komodo', name: 'Komodo Twist', laps: 3,
    desc: 'Tight S-curves through black-sand dunes',
    pts: [[0,-460],[260,-430],[430,-180],[260,40],[420,260],[140,420],[-140,470],[-380,300],[-300,40],[-460,-180],[-260,-380]],
    width: 132,
    ridge: null, hairpinAt: 0.42, chicaneAt: 0.55,
    geyser: { at: 0.81, period: 5.0, radius: 80, push: 220 },
    lavaPools: [[560,120],[-560,-140],[60,-620]],
    ground: '#120f16',
  },
  {
    id: 'garuda', name: 'Garuda Sweep', laps: 3,
    desc: 'Fast sweepers under the volcano plume',
    pts: [[0,-560],[420,-460],[620,-120],[420,180],[560,420],[140,520],[-320,480],[-580,180],[-420,-220],[-220,-480]],
    width: 168,
    ridge: { from: 0.18, to: 0.30, width: 110 },
    hairpinAt: 0.62, chicaneAt: 0.70,
    geyser: null,
    lavaPools: [[720,-40],[-700,60],[0,680]],
    ground: '#160f12',
  },
];

const SAMPLES = 720; // centreline samples per track

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Build a sampled track: pts (centreline), tangents, cumulative length, per-sample width.
export function buildTrack(def) {
  const pts = def.pts, n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      raw.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // Resample to evenly spaced points
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const step = total / SAMPLES;
  const samples = [];
  let j = 0;
  for (let s = 0; s < SAMPLES; s++) {
    const d = s * step;
    while (j < raw.length - 1 && cum[j + 1] < d) j++;
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = (d - cum[j]) / segLen;
    const a = raw[j], b = raw[(j + 1) % raw.length];
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: d });
  }
  // Tangents + per-sample half-width (ridge narrows the road)
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 1 + SAMPLES) % SAMPLES], b = samples[(i + 1) % SAMPLES];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len; samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty; samples[i].ny = samples[i].tx;
    const prog = i / SAMPLES;
    let w = def.width / 2;
    if (def.ridge && prog >= def.ridge.from && prog <= def.ridge.to) w = def.ridge.width / 2;
    samples[i].half = w;
  }
  return { def, samples, length: total, step };
}

// Nearest centreline sample to (x,y). Brute force over 720 samples is cheap
// (4 cars x 720 = ~3k distance checks per frame).
export function nearestSample(track, x, y) {
  let best = 0, bestD = Infinity;
  const s = track.samples;
  for (let i = 0; i < s.length; i++) {
    const dx = s[i].x - x, dy = s[i].y - y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = s[best];
  const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
  const along = (x - p.x) * p.tx + (y - p.y) * p.ty;
  return { index: best, progress: (best / SAMPLES + along / track.length + 1) % 1, lat, dist: Math.sqrt(bestD), sample: p };
}

// Surface under a car: asphalt / kerb / dirt / lava. Lava ridge = lava both sides.
export function surfaceAt(track, x, y) {
  const ns = nearestSample(track, x, y);
  const a = Math.abs(ns.lat), half = ns.sample.half;
  if (a <= half) return { kind: 'asphalt', grip: 1.0, ns };
  if (a <= half + 14) return { kind: 'kerb', grip: 0.82, ns };
  if (a <= half + 46) return { kind: 'dirt', grip: 0.55, ns };
  return { kind: 'lava', grip: 0.28, ns };
}

export function geyserState(def, time) {
  if (!def.geyser) return { active: false, phase: 0 };
  const phase = (time % def.geyser.period) / def.geyser.period;
  return { active: phase > 0.55 && phase < 0.85, phase };
}

export function trackPointAt(track, progress) {
  const i = Math.floor(((progress % 1) + 1) % 1 * SAMPLES) % SAMPLES;
  return track.samples[i];
}

export { clamp };
