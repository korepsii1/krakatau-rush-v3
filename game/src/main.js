// Krakatau Rush v3 — bootstrap: menu, countdown, race loop, results, shots.
// Plain canvas 2D, no libraries, no network.
import { TRACKS } from './tracks.js';
import { CARS } from './cars.js';
import { createRace, stepRace } from './race.js';
import { Renderer, fmtTime } from './render.js';
import { Input } from './input.js';
import { EngineAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const renderer = new Renderer(canvas);
const input = new Input();
const audio = new EngineAudio();

let trackIdx = 0, carIdx = 0;
let state = 'menu'; // menu | countdown | racing | paused | results
let race = null;
let countdownT = 0;
let banner = '', sub = '';
let resultsShown = false;
let menuRects = [];

function newRace() {
  race = createRace(TRACKS[trackIdx], CARS[carIdx].id, seed);
  return race;
}

function startCountdown() {
  newRace();
  state = 'countdown';
  countdownT = 3.6;
  banner = '3'; sub = '';
}

function drawMenu() {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#160f12';
  ctx.fillRect(0, 0, W, H);
  // Volcano glow backdrop.
  const g = ctx.createRadialGradient(W / 2, 130, 20, W / 2, 130, 420);
  g.addColorStop(0, 'rgba(255,110,20,0.5)');
  g.addColorStop(1, 'rgba(255,110,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('KRAKATAU RUSH v3', W / 2, 96);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText('Wide-frame volcano racing — drift the lava ridge, own the hairpin', W / 2, 132);
  menuRects = [];
  // Track cards.
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb13c';
  ctx.fillText('PICK A TRACK', 90, 190);
  TRACKS.forEach((t, i) => {
    const x = 90 + i * 370, y = 205, w = 350, h = 120;
    menuRects.push({ x, y, w, h, kind: 'track', idx: i });
    ctx.fillStyle = i === trackIdx ? 'rgba(255,178,60,0.25)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = i === trackIdx ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = i === trackIdx ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(t.name, x + 16, y + 34);
    ctx.fillStyle = '#ccc';
    ctx.font = '15px sans-serif';
    ctx.fillText(t.desc, x + 16, y + 62);
    ctx.fillText(`${t.laps} laps  •  ~45 sec`, x + 16, y + 92);
  });
  // Car cards.
  ctx.fillStyle = '#ffb13c';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PICK A CAR', 90, 375);
  CARS.forEach((c, i) => {
    const x = 90 + i * 280, y = 390, w = 260, h = 110;
    menuRects.push({ x, y, w, h, kind: 'car', idx: i });
    ctx.fillStyle = i === carIdx ? 'rgba(255,178,60,0.25)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = i === carIdx ? '#ffd23f' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = i === carIdx ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.roundRect(x + 16, y + 18, 52, 26, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(c.name, x + 80, y + 38);
    ctx.fillStyle = '#ccc';
    ctx.font = '14px sans-serif';
    ctx.fillText(c.desc, x + 16, y + 72);
  });
  // Start button.
  menuRects.push({ x: W / 2 - 130, y: 540, w: 260, h: 64, kind: 'start', idx: 0 });
  ctx.fillStyle = '#ff5a1a';
  ctx.beginPath(); ctx.roundRect(W / 2 - 130, 540, 260, 64, 12); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE', W / 2, 581);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#aaa';
  ctx.fillText('Arrows / WASD drive  •  Space handbrake  •  P pause  •  M mute', W / 2, 640);
}

function drawResults() {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = 'rgba(8,6,10,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('RESULTS', W / 2, 130);
  const order = [...race.results].sort((a, b) => a.time - b.time);
  order.forEach((r, i) => {
    const y = 210 + i * 62;
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.roundRect(W / 2 - 240, y - 30, 480, 48, 10); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${r.name} — ${r.car}`, W / 2 - 224, y + 2);
    ctx.textAlign = 'right';
    ctx.fillText(fmtTime(r.time), W / 2 + 224, y + 2);
  });
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press Enter to race again', W / 2, 520);
}

input.onKey = (key) => {
  if (key === 'm' || key === 'M') { audio.ensure(); audio.toggleMute(); return; }
  if (state === 'menu' && key === 'Enter') { startCountdown(); return; }
  if (state === 'racing' && (key === 'p' || key === 'P')) { state = 'paused'; banner = 'PAUSED'; sub = 'Press P to resume'; return; }
  if (state === 'paused' && (key === 'p' || key === 'P')) { state = 'racing'; banner = ''; sub = ''; return; }
  if (state === 'results' && key === 'Enter') { state = 'menu'; resultsShown = false; return; }
};

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  const click = input.consumeClick();
  if (state === 'menu') {
    if (click) {
      for (const r of menuRects) {
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
          if (r.kind === 'track') trackIdx = r.idx;
          if (r.kind === 'car') carIdx = r.idx;
          if (r.kind === 'start') startCountdown();
        }
      }
    }
    drawMenu();
  } else if (state === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT - 0.6);
    banner = countdownT <= 0.6 ? 'GO!' : String(Math.max(1, n));
    sub = `${TRACKS[trackIdx].name} — ${CARS[carIdx].name}`;
    if (!race) newRace();
    renderer.draw(race, { banner, sub }, race.time);
    if (countdownT <= 0) {
      race.go = true;
      state = 'racing';
      banner = ''; sub = '';
    }
  } else if (state === 'racing') {
    const drive = input.drive();
    const player = race.drivers.find((d) => d.isPlayer);
    player.braking = drive.brake > 0;
    audio.ensure();
    audio.update(player.phys.speed, drive.throttle);
    stepRace(race, drive, dt);
    renderer.draw(race, { banner, sub }, race.time);
    if (race.over && !resultsShown) {
      resultsShown = true;
      state = 'results';
    }
  } else if (state === 'paused') {
    renderer.draw(race, { banner, sub }, race.time);
  } else if (state === 'results') {
    renderer.draw(race, { banner: '', sub: '' }, race.time);
    drawResults();
  }
  requestAnimationFrame(frame);
}

// Shot mode: deterministic staged frame for screenshots, no input needed.
if (shot) {
  const shotTrack = shot === 'overtake' ? 1 : 0; // overtake shows the second track
  trackIdx = shotTrack;
  carIdx = 0;
  newRace();
  const ui = stageShot(race, shot, seed);
  // Render loop keeps painting the staged frame; headless captures it.
  const shotFrame = () => {
    renderer.draw(race, ui, race.time);
    requestAnimationFrame(shotFrame);
  };
  requestAnimationFrame(shotFrame);
} else {
  requestAnimationFrame(frame);
}
