// AiDriver — rival brains. Follow the racing line, brake for the hairpin,
// make mistakes there, rubber-band to keep the race tight, and block when ahead.
import { clamp, wrapAngle } from './random.js';

export function aiInput(race, driver, dt) {
  const track = race.track;
  const phys = driver.phys;
  // Look-ahead point on the centreline, further ahead the faster we go.
  const look = clamp(0.012 + Math.abs(phys.speed) * 0.000028, 0.012, 0.045);
  const target = track.samples[Math.floor(((driver.progress + look) % 1) * track.samples.length)];
  const dx = target.x - phys.x, dy = target.y - phys.y;
  const wantAngle = Math.atan2(dy, dx);
  let steer = clamp(wrapAngle(wantAngle - phys.angle) * 1.9, -1, 1);

  // Corner ahead? Brake before the hairpin / chicane / tight bends.
  const aheadIdx = Math.floor(((driver.progress + 0.03) % 1) * track.samples.length);
  const a = track.samples[aheadIdx], b = track.samples[(aheadIdx + 14) % track.samples.length];
  const bend = Math.abs(wrapAngle(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)));
  const hairpinNear = Math.abs(driver.progress - track.def.hairpinAt) < 0.045 ||
    Math.abs(driver.progress - track.def.chicaneAt) < 0.035;
  let throttle = 1, brake = 0;
  const spd = Math.abs(phys.speed);
  if ((bend > 0.16 && spd > 300) || (hairpinNear && spd > 330)) { brake = 0.9; throttle = 0; }

  // Rival mistakes: each AI has a mistake timer; at the hairpin it may brake
  // late and run wide (steer too little, throttle too long).
  if (driver.mistakeT > 0) {
    driver.mistakeT -= dt;
    steer *= 0.45; throttle = 1; brake = 0;
  } else if (hairpinNear && driver.rng() < 0.004) {
    driver.mistakeT = 0.9 + driver.rng() * 0.7;
  }

  // Rubber-banding: fall behind -> faster, pull ahead -> lift off a touch.
  const player = race.drivers[0];
  const gap = driver.totalProgress - player.totalProgress; // laps-aware gap
  let topBoost = 0;
  if (gap < -0.06) topBoost = 42;        // trailing: extra pace to catch up
  else if (gap > 0.10) topBoost = -26;   // leading: ease off, race stays tight
  driver.topBoost = topBoost;

  // Blocking: if the player is right behind, drift toward the player's line.
  const pGap = player.totalProgress - driver.totalProgress;
  if (pGap > 0 && pGap < 0.012 && driver.lap === player.lap) {
    const pLat = player.lat;
    steer += clamp((pLat - driver.lat) * 0.01, -0.3, 0.3);
  }
  return { throttle, brake, steer: clamp(steer, -1, 1), handbrake: false };
}

export { clamp, wrapAngle };
