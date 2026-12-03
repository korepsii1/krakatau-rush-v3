# Krakatau Rush v3

[![bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/korepsii1/krakatau-rush-v3/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/korepsii1/krakatau-rush-v3/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Wide-frame volcano racing for the make.fun best-racing-game bounty. Top-down 2D
canvas, plain JavaScript, no libraries, no network — just you, three rivals,
and a volcano that wants you in the lava.

## What is new in v3

v2's close chase camera made the frame narrow and dark and lost the top-down
identity. v3 throws it out and rebuilds the feel instead:

- **Wide-frame camera** — ~1.5–2 screens of track visible, north always up,
  smooth zoom-out as speed rises, micro-shake on hits and drifts. Minimap stays.
- **DriftPhysics** — a real slip-angle model: velocity is independent of
  heading, grip pulls it back; handbrake, hard-braking weight transfer and
  loose surfaces (kerb / dirt / lava) all cut rear grip so the tail steps out
  for real. Smoke, brake lights, wall sparks, speed lines and a near-miss boost.
- **SkidMarks** — permanent marks that pile up lap after lap; the racing line
  visibly darkens as the race goes on.
- **Hero track moments** — Krakatau Ring rebuilt with a narrow lava ridge
  (lava glowing on both sides), a hairpin + chicane braking zone, and a
  rhythmic geyser that erupts across the braking zone. Three tracks, ~15 s
  laps, ~45 s races, 3 laps.
- **LavaLighting** — pulsing orange lava glow against dark blue-grey asphalt,
  striped kerbs, cracked asphalt, cliff shadows, drifting ash, orange tint on
  cars running hot. Cars are 30–40% bigger on screen, each a distinct solid
  colour, with a gold ring on the player car.
- **AI** — three rivals with rubber-banding (races stay tight to the finish),
  hairpin mistakes, and blocking when you sit on their bumper. Everyone
  finishes with real times and a small spread.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys / WASD | Steer, accelerate, brake |
| Space | Handbrake (kick the tail out) |
| P | Pause |
| M | Mute engine |
| Enter | Confirm / race again |
| Mouse | Pick track and car in the menu |

HUD: lap counter, speed readout, position, standings with finish times,
race time, minimap, and a bold checkered finish line. Countdown 3-2-1-GO,
results screen with real finish times.

## Tracks & cars

- **Krakatau Ring** — lava ridge, hairpin chicane, geyser braking zone
- **Komodo Twist** — tight S-curves through black-sand dunes
- **Garuda Sweep** — fast sweepers under the volcano plume
- **Garuda GT** (balanced) · **Komodo K1** (grippy) · **Banteng Buggy**
  (drift king, fastest top end) · **Merapi M2** (all-rounder)

## Files

- `game/index.html` — page + canvas
- `game/src/main.js` — menu, countdown, race loop, results, shot mode
- `game/src/race.js` — pure race core (laps, positions, finishes, collisions)
- `game/src/physics.js` — DriftPhysics slip-angle model + weight transfer
- `game/src/tracks.js` — track definitions, Catmull-Rom centrelines, surfaces
- `game/src/ai.js` — AiDriver: racing line, hairpin mistakes, rubber-band, blocking
- `game/src/render.js` — wide camera, LavaLighting, SkidMarks, HUD, minimap
- `game/src/shots.js` — deterministic staged screenshots
- `game/src/input.js`, `game/src/audio.js`, `game/src/random.js` — input, WebAudio engine, seeded RNG
- `vendor/makefun-game.ts` — make.fun dossier builder (vendored)
- `tools/probe.mjs` — deterministic probe: all 12 track × car combos race to the finish

## Play & test

```sh
node serve.ts            # playtest at http://localhost:8080/
node tools/probe.mjs     # 12-combination deterministic race probe
node main.ts             # writes /output/dossier.json
```

Deterministic screenshots: `game/index.html?shot=race|start|overtake|finish&seed=7`.
