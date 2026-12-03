// Race core — pure logic, no DOM. Shared by the browser game and the probe:
// create a race, step it with a player input, read positions / laps / times.
import { buildTrack, nearestSample, surfaceAt, geyserState, trackPointAt } from './tracks.js';
import { DriftPhysics } from './physics.js';
import { carById, CARS } from './cars.js';
import { aiInput } from './ai.js';
import { mulberry32, clamp } from './random.js';

export const LAP_COUNT = 3;
export const MAX_SKID = 2600;

export function createRace(trackDef, playerCarId, seed = 7, opts = {}) {
  const track = buildTrack(trackDef);
  const rng = mulberry32(seed);
  const playerCar = carById(playerCarId);
  // Grid: player last (P4) so the opening lap has overtakes; rivals ahead.
  const gridCars = [CARS[1], CARS[2], CARS[3], playerCar];
  const start = track.samples[0];
  const drivers = gridCars.map((car, i) => {
    const isPlayer = i === 3;
    const slot = isPlayer ? 3 : i; // player starts at the back (P4), rivals ahead
    const back = 30 + slot * 72;   // 72u spacing — fits the 35%-bigger cars
    const lat = (slot % 2 === 0 ? -1 : 1) * 36;
    const px = start.x - start.tx * back + start.nx * lat;
    const py = start.y - start.ty * back + start.ny * lat;
    const phys = new DriftPhysics(car);
    phys.reset(px, py, Math.atan2(start.ty, start.tx));
    return {
      name: isPlayer ? 'YOU' : car.name, car, phys, isPlayer,
      progress: 0, totalProgress: -back / track.length, lap: 1,
      lat, finished: false, finishTime: null, bestLap: null, lapStart: 0,
      mistakeT: 0, topBoost: 0, rng: mulberry32(seed * 31 + i * 977 + 13),
      nearMissCd: 0, boostFlash: 0, lavaT: 0, shake: 0, position: i + 1,
    };
  });
  return {
    track, seed, time: 0, go: false, over: false,
    drivers, skidMarks: [], smoke: [], sparks: [],
    winner: null, results: [], rng,
    laps: trackDef.laps || LAP_COUNT,
    geyser: trackDef.geyser || null,
    events: [],
  };
}

function applySurface(race, d, dt) {
  const p = d.phys;
  const surf = surfaceAt(race.track, p.x, p.y);
  d.lat = surf.ns.lat;
  d.surface = surf.kind;
  // Soft outer wall: beyond dirt, bounce back toward the centreline.
  const half = surf.ns.sample.half;
  if (Math.abs(surf.ns.lat) > half + 78) {
    const s = surf.ns.sample;
    const push = (Math.abs(surf.ns.lat) - (half + 78)) * 6;
    p.x -= s.nx * Math.sign(surf.ns.lat) * push * dt * 10;
    p.y -= s.ny * Math.sign(surf.ns.lat) * push * dt * 10;
    p.vx *= 0.94; p.vy *= 0.94;
    d.shake = Math.max(d.shake, 0.35);
    if (race.time - (d.lastSpark || 0) > 0.12) {
      d.lastSpark = race.time;
      race.sparks.push({ x: p.x, y: p.y, t: 0.4, kind: 'wall' });
    }
  }
  if (surf.kind === 'lava') {
    d.lavaT += dt;
    p.vx *= (1 - 1.6 * dt); p.vy *= (1 - 1.6 * dt);
    if (race.time - (d.lastSpark || 0) > 0.15) {
      d.lastSpark = race.time;
      race.sparks.push({ x: p.x, y: p.y, t: 0.5, kind: 'lava' });
    }
  } else d.lavaT = Math.max(0, d.lavaT - dt);
  return surf.grip;
}

function geyserPush(race, d, dt) {
  const g = race.geyser;
  if (!g) return;
  const st = geyserState(race.track.def, race.time);
  race.geyserActive = st.active;
  if (!st.active) return;
  const gp = trackPointAt(race.track, g.at);
  const dx = d.phys.x - gp.x, dy = d.phys.y - gp.y;
  const dist = Math.hypot(dx, dy);
  if (dist < g.radius + 30 && dist > 1) {
    const f = g.push * (1 - dist / (g.radius + 30)) * dt;
    d.phys.vx += (dx / dist) * f;
    d.phys.vy += (dy / dist) * f;
    d.shake = Math.max(d.shake, 0.25);
  }
}

export function stepRace(race, playerInput, dt) {
  if (race.over) return race;
  dt = Math.min(dt, 1 / 30);
  if (race.go) race.time += dt;
  const track = race.track;

  for (const d of race.drivers) {
    if (d.finished) continue;
    const input = d.isPlayer ? playerInput : aiInput(race, d, dt);
    // Rubber-band top speed (AI only).
    const savedTop = d.car.topSpeed;
    if (!d.isPlayer && d.topBoost) d.phys.car = { ...d.car, topSpeed: d.car.topSpeed + d.topBoost };
    const grip = applySurface(race, d, dt);
    d.phys.step(input, grip, dt);
    d.phys.car = d.car;
    geyserPush(race, d, dt);
    // Progress + lap counting (wrap-aware).
    const ns = nearestSample(track, d.phys.x, d.phys.y);
    let delta = ns.progress - d.progress;
    if (delta > 0.5) delta -= 1;
    if (delta < -0.5) delta += 1;
    d.progress = ns.progress;
    d.totalProgress += delta;
    d.lat = ns.lat;
    const lapNow = Math.floor(d.totalProgress) + 1;
    if (lapNow > d.lap && race.go) {
      const lapTime = race.time - d.lapStart;
      if (lapTime > 4 && (!d.bestLap || lapTime < d.bestLap)) d.bestLap = lapTime;
      d.lapStart = race.time;
      d.lap = lapNow;
      if (d.lap > race.laps) {
        d.finished = true;
        d.finishTime = race.time;
        race.results.push({ name: d.name, car: d.car.name, color: d.car.color, time: race.time, isPlayer: d.isPlayer });
        if (!race.winner) race.winner = d;
      }
    }
    // Drift smoke + permanent skid marks (the racing line darkens lap by lap).
    if (d.phys.drifting && race.go) {
      race.smoke.push({ x: d.phys.x, y: d.phys.y, t: 0.7, r: 10 + race.rng() * 8 });
      if (race.skidMarks.length < MAX_SKID) {
        race.skidMarks.push({ x: d.phys.x, y: d.phys.y, a: d.phys.angle, s: d.phys.slip });
      }
    }
    d.shake = Math.max(0, d.shake - dt * 2);
    d.boostFlash = Math.max(0, d.boostFlash - dt);
    d.nearMissCd = Math.max(0, d.nearMissCd - dt);
  }

  // Car-car collisions: soft push-apart + speed scrub.
  const ds = race.drivers;
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const a = ds[i].phys, b = ds[j].phys;
    const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
    if (dist < 56 && dist > 0.01) {
      const push = (56 - dist) / 2, nx = dx / dist, ny = dy / dist;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const av = a.vx * nx + a.vy * ny, bv = b.vx * nx + b.vy * ny;
      const swap = (av + bv) / 2;
      a.vx += nx * (swap - av) * 0.5; a.vy += ny * (swap - av) * 0.5;
      b.vx += nx * (swap - bv) * 0.5; b.vy += ny * (swap - bv) * 0.5;
      ds[i].shake = Math.max(ds[i].shake, 0.3); ds[j].shake = Math.max(ds[j].shake, 0.3);
    }
  }

  // Near-miss boost: player threads past a rival closely and quickly.
  const player = ds.find((d) => d.isPlayer);
  if (player && !player.finished && player.nearMissCd <= 0) {
    for (const d of ds) {
      if (d.isPlayer || d.finished) continue;
      const dist = Math.hypot(d.phys.x - player.phys.x, d.phys.y - player.phys.y);
      const relSpeed = Math.abs(player.phys.speed - d.phys.speed);
      if (dist < 62 && dist > 40 && relSpeed > 55) {
        player.phys.vx += Math.cos(player.phys.angle) * 90;
        player.phys.vy += Math.sin(player.phys.angle) * 90;
        player.boostFlash = 0.8; player.nearMissCd = 2.5;
        race.events.push({ type: 'nearmiss', t: race.time });
        break;
      }
    }
  }

  // Age transient effects.
  race.smoke = race.smoke.filter((s) => (s.t -= dt) > 0).slice(-160);
  race.sparks = race.sparks.filter((s) => (s.t -= dt) > 0).slice(-80);

  // Positions by total progress.
  const order = [...ds].sort((a, b) => b.totalProgress - a.totalProgress);
  order.forEach((d, i) => { d.position = i + 1; });
  race.leader = order[0];

  if (race.results.length === ds.length) race.over = true;
  if (race.go && race.time > 180) { // safety net: nobody should ever need this
    for (const d of ds) if (!d.finished) { d.finished = true; d.finishTime = race.time; race.results.push({ name: d.name, car: d.car.name, color: d.car.color, time: race.time, isPlayer: d.isPlayer }); }
    race.over = true;
  }
  return race;
}

// Deterministic auto-drive for the probe: full-throttle racing line follower.
export function probeInput(race, driver) {
  return aiInput(race, driver, 1 / 60);
}

export { clamp };
