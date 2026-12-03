// Deterministic probe: every track x car combination (3 x 4 = 12) must run a
// full race to the finish with no NaN and no error. Run twice; results must
// be identical. Usage: node tools/probe.mjs [seed]
import { TRACKS } from '../game/src/tracks.js';
import { CARS } from '../game/src/cars.js';
import { createRace, stepRace, probeInput } from '../game/src/race.js';

const seed = parseInt(process.argv[2] || '7', 10);
const dt = 1 / 60;

function runOnce() {
  const rows = [];
  for (const track of TRACKS) {
    for (const car of CARS) {
      const race = createRace(track, car.id, seed);
      race.go = true;
      let steps = 0;
      let nan = false;
      while (!race.over && steps < 60 * 240) {
        const player = race.drivers.find((d) => d.isPlayer);
        const input = probeInput(race, player);
        stepRace(race, input, dt);
        steps++;
        for (const d of race.drivers) {
          if (!isFinite(d.phys.x) || !isFinite(d.phys.y) || !isFinite(d.phys.speed) || !isFinite(d.totalProgress)) nan = true;
        }
        if (nan) break;
      }
      const finished = race.drivers.filter((d) => d.finished).length;
      const times = race.results.map((r) => `${r.name}=${r.time.toFixed(2)}`).join(' ');
      rows.push({ track: track.id, car: car.id, steps, finished, nan, over: race.over, times, playerTime: race.results.find((r) => r.isPlayer)?.time ?? null });
    }
  }
  return rows;
}

const a = runOnce();
const b = runOnce();
let fail = 0;
for (const r of a) {
  const ok = r.finished === 4 && r.over && !r.nan && r.playerTime != null;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${r.track}/${r.car} steps=${r.steps} finished=${r.finished}/4 player=${r.playerTime == null ? 'DNF' : r.playerTime.toFixed(2) + 's'} ${r.times}`);
}
const identical = JSON.stringify(a) === JSON.stringify(b);
console.log(`determinism: ${identical ? 'IDENTICAL (2 runs match)' : 'MISMATCH — runs differ!'}`);
if (!identical) fail++;
console.log(fail === 0 ? 'PROBE: ALL 12 COMBINATIONS PASS' : `PROBE: ${fail} FAILURE(S)`);
process.exit(fail === 0 ? 0 : 1);
