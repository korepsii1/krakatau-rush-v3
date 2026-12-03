// Deterministic staged screenshots (?shot=race|start|overtake|finish&seed=7).
// Each shot teleports the cars to a canned, seeded moment and pre-seeds the
// skid marks / smoke so the frame reads instantly, with no input needed.
import { mulberry32 } from './random.js';
import { trackPointAt } from './tracks.js';

function placeAt(race, driver, progress, lat) {
  const p = trackPointAt(race.track, progress);
  driver.phys.reset(p.x + p.nx * lat, p.y + p.ny * lat, Math.atan2(p.ty, p.tx));
  driver.progress = progress;
  driver.totalProgress = progress;
  driver.lat = lat;
}

function seedSkids(race, rng, progress, count) {
  for (let i = 0; i < count; i++) {
    const pr = progress - (rng() * 0.05);
    const p = trackPointAt(race.track, pr);
    const lat = (rng() - 0.5) * 60;
    race.skidMarks.push({
      x: p.x + p.nx * lat, y: p.y + p.ny * lat,
      a: Math.atan2(p.ty, p.tx) + (rng() - 0.5) * 0.5,
      s: rng() > 0.5 ? 0.3 : -0.3,
    });
  }
}

function settle(race) {
  // Recompute live HUD state after teleporting cars: speed readouts and
  // positions must match the staged layout, not the pre-stage race.
  for (const d of race.drivers) d.phys.speed = d.phys.forwardSpeed();
  const order = [...race.drivers].sort((a, b) => b.totalProgress - a.totalProgress);
  order.forEach((d, i) => { d.position = i + 1; });
}

export function stageShot(race, shot, seed = 7) {
  const rng = mulberry32(seed * 101 + shot.length * 17);
  const d = race.drivers;
  const player = d.find((x) => x.isPlayer);
  if (shot === 'start') {
    // Grid at GO: all four cars on the line, lights out.
    race.go = true; race.time = 0.4;
    settle(race);
    return { banner: 'GO!', sub: `${race.track.def.name} — ${race.track.def.desc}` };
  }
  if (shot === 'overtake') {
    // Side-by-side duel on the second track, mid-corner.
    race.go = true; race.time = 24.3;
    placeAt(race, player, 0.52, -26);
    placeAt(race, d[0], 0.525, 30);
    placeAt(race, d[1], 0.50, -40);
    placeAt(race, d[2], 0.47, 36);
    player.phys.vx = Math.cos(player.phys.angle) * 430;
    player.phys.vy = Math.sin(player.phys.angle) * 430;
    player.totalProgress = 1.52; player.lap = 2;
    d[0].totalProgress = 1.525; d[0].lap = 2;
    d[1].totalProgress = 1.50; d[1].lap = 2;
    d[2].totalProgress = 1.47; d[2].lap = 2;
    seedSkids(race, rng, 0.52, 90);
    for (let i = 0; i < 14; i++) race.smoke.push({ x: player.phys.x - i * 6, y: player.phys.y - i * 3, t: 0.6, r: 12 });
    settle(race);
    return { banner: '', sub: '' };
  }
  if (shot === 'finish') {
    // Final lap, player crossing the line first.
    race.go = true; race.time = 46.8;
    placeAt(race, player, 0.998, -8);
    placeAt(race, d[0], 0.985, 28);
    placeAt(race, d[1], 0.972, -30);
    placeAt(race, d[2], 0.955, 10);
    player.phys.vx = Math.cos(player.phys.angle) * 520;
    player.phys.vy = Math.sin(player.phys.angle) * 520;
    player.totalProgress = 2.998; player.lap = 3;
    d[0].totalProgress = 2.985; d[0].lap = 3;
    d[1].totalProgress = 2.972; d[1].lap = 3;
    d[2].totalProgress = 2.955; d[2].lap = 3;
    seedSkids(race, rng, 0.99, 60);
    settle(race);
    return { banner: 'FINISH!', sub: 'Krakatau Rush v3 — 3 laps' };
  }
  // Default 'race': the hero moment — drifting on the lava ridge, all four
  // cars in frame, skid marks + smoke + glowing lava walls.
  race.go = true; race.time = 18.6;
  const ridgeMid = race.track.def.ridge ? (race.track.def.ridge.from + race.track.def.ridge.to) / 2 : 0.37;
  placeAt(race, player, ridgeMid, -12);
  player.phys.angle += 0.38; // mid-drift yaw
  player.phys.vx = Math.cos(player.phys.angle - 0.38) * 470;
  player.phys.vy = Math.sin(player.phys.angle - 0.38) * 470;
  player.phys.drifting = true;
  placeAt(race, d[0], ridgeMid + 0.012, 34);
  placeAt(race, d[1], ridgeMid - 0.015, 30);
  placeAt(race, d[2], ridgeMid - 0.03, -34);
  player.totalProgress = ridgeMid; player.lap = 2;
  d[0].totalProgress = ridgeMid + 0.012; d[0].lap = 2;
  d[1].totalProgress = ridgeMid - 0.015; d[1].lap = 2;
  d[2].totalProgress = ridgeMid - 0.03; d[2].lap = 2;
  seedSkids(race, rng, ridgeMid, 170);
  for (let i = 0; i < 22; i++) {
    race.smoke.push({ x: player.phys.x - Math.cos(player.phys.angle) * i * 9, y: player.phys.y - Math.sin(player.phys.angle) * i * 9, t: 0.7, r: 11 + (i % 5) });
  }
  settle(race);
    return { banner: '', sub: '' };
}
