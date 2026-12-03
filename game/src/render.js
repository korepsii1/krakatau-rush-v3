// Render — wide-frame top-down camera (north always up), LavaLighting
// (pulsing orange glow against dark blue asphalt), permanent SkidMarks,
// ash, geyser steam, big cars with sharp shadows and a gold player ring.
import { clamp, lerp, mulberry32 } from './random.js';
import { geyserState, trackPointAt } from './tracks.js';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.zoom = 0.62;
    this.shakeT = 0;
    this.rng = mulberry32(99); // deterministic spark jitter (keeps shots reproducible)
    const arng = mulberry32(7); // deterministic ash (same positions every run)
    this.ash = [];
    for (let i = 0; i < 90; i++) this.ash.push({ x: arng() * 1400 - 700, y: arng() * 1400 - 700, s: 1 + arng() * 2.5, v: 12 + arng() * 26 });
  }

  // Wide frame: ~1.5-2 screens of track visible. Zooms out smoothly with speed.
  cameraFor(player, dt) {
    const targetZoom = clamp(0.66 - Math.abs(player.phys.speed) * 0.00016, 0.42, 0.66);
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * 2.5);
    let sx = 0, sy = 0;
    if (player.shake > 0.05) {
      this.shakeT += dt * 40;
      const m = player.shake * 7;
      sx = Math.sin(this.shakeT * 1.7) * m; sy = Math.cos(this.shakeT * 2.3) * m;
    }
    return { x: player.phys.x + sx, y: player.phys.y + sy, zoom: this.zoom };
  }

  draw(race, ui, time) {
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height;
    const player = race.drivers.find((d) => d.isPlayer);
    const cam = this.cameraFor(player, 1 / 60);
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2); // lava heartbeat
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = race.track.def.ground;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    this.drawLava(ctx, race, pulse);
    this.drawTrack(ctx, race, time, pulse);
    this.drawSkidMarks(ctx, race);
    this.drawGeyser(ctx, race, time);
    for (const d of race.drivers) this.drawCar(ctx, d, time, pulse);
    this.drawEffects(ctx, race);
    ctx.restore();

    this.drawAsh(ctx, race, cam, time); // screen space, after the world transform
    this.drawHud(ctx, race, ui, W, H);
    this.drawMinimap(ctx, race, W, H);
  }

  // LavaLighting: glowing pools + the ridge's lava walls on both sides.
  drawLava(ctx, race, pulse) {
    const def = race.track.def;
    for (const [lx, ly] of def.lavaPools) {
      const r = 120 + pulse * 26;
      const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, r);
      g.addColorStop(0, `rgba(255,190,60,${0.95})`);
      g.addColorStop(0.45, `rgba(255,110,20,${0.75 + pulse * 0.2})`);
      g.addColorStop(1, 'rgba(180,30,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.arc(lx, ly, 46 + pulse * 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(lx - 12, ly - 8, 18 + pulse * 5, 0, Math.PI * 2); ctx.fill();
    }
    // Lava along the narrow ridge: two glowing walls flanking the road.
    if (def.ridge) {
      const s = race.track.samples;
      const i0 = Math.floor(def.ridge.from * s.length), i1 = Math.floor(def.ridge.to * s.length);
      for (let i = i0; i < i1; i += 2) {
        const p = s[i];
        for (const side of [-1, 1]) {
          const lx = p.x + p.nx * side * (p.half + 42), ly = p.y + p.ny * side * (p.half + 42);
          const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 66 + pulse * 14);
          g.addColorStop(0, `rgba(255,140,30,${0.55 + pulse * 0.3})`);
          g.addColorStop(1, 'rgba(200,40,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, ly, 66 + pulse * 14, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  // Ribbon polygon: left edge forward + right edge backward, so the road is
  // a true ribbon (filling the centreline loop would fill the whole infield).
  ribbonPath(ctx, race, halfFn) {
    const s = race.track.samples, n = s.length;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = s[i], h = halfFn(p);
      const x = p.x + p.nx * h, y = p.y + p.ny * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = n - 1; i >= 0; i--) {
      const p = s[i], h = halfFn(p);
      ctx.lineTo(p.x - p.nx * h, p.y - p.ny * h);
    }
    ctx.closePath();
  }

  drawTrack(ctx, race, time, pulse) {
    const s = race.track.samples, n = s.length;
    const path = (offset) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const p = s[i % n];
        const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    const half = (p) => p.half;
    // Cliff shadow under the road.
    ctx.save();
    ctx.translate(10, 14);
    this.ribbonPath(ctx, race, (p) => p.half + 6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    ctx.restore();
    // Kerb: striped red edge — a slightly wider ribbon underneath.
    this.ribbonPath(ctx, race, (p) => p.half + 10);
    ctx.fillStyle = '#8c1f28';
    ctx.fill();
    // Kerb stripes: short ticks along both edges.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 7;
    for (let i = 0; i < n; i += 12) {
      const p = s[i];
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + p.nx * side * (p.half - 2), p.y + p.ny * side * (p.half - 2));
        ctx.lineTo(p.x + p.nx * side * (p.half + 8), p.y + p.ny * side * (p.half + 8));
        ctx.stroke();
      }
    }
    // Asphalt: dark blue-grey, extreme contrast vs the lava.
    this.ribbonPath(ctx, race, half);
    ctx.fillStyle = '#232a38';
    ctx.fill();
    // Cracked asphalt: short dark seams scattered on the road.
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i += 7) {
      const p = s[i];
      const off = ((i * 37) % 100) - 50;
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * off, p.y + p.ny * off);
      ctx.lineTo(p.x + p.nx * off + 14, p.y + p.ny * off + 9);
      ctx.stroke();
    }
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(230,235,255,0.5)';
    ctx.lineWidth = 4;
    path(0);
    ctx.stroke();
    ctx.setLineDash([]);
    // Start / finish line: bold checkers.
    const f = s[0];
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(Math.atan2(f.ty, f.tx) + Math.PI / 2);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#fff' : '#111';
      ctx.fillRect(-f.half + c * (f.half * 2 / 10), -8 + r * 8, f.half * 2 / 10, 8);
    }
    ctx.restore();
  }

  // SkidMarks: permanent dark arcs that pile up lap after lap — the racing
  // line literally darkens as the race goes on.
  drawSkidMarks(ctx, race) {
    if (race.skidMarks.length === 0) return;
    ctx.strokeStyle = 'rgba(8,8,12,0.55)';
    ctx.lineCap = 'round';
    for (const m of race.skidMarks) {
      ctx.lineWidth = 5;
      ctx.beginPath();
      const dx = Math.cos(m.a), dy = Math.sin(m.a);
      const px = -dy * Math.sign(m.s || 1), py = dx * Math.sign(m.s || 1);
      ctx.moveTo(m.x - dx * 10 + px * 9, m.y - dy * 10 + py * 9);
      ctx.lineTo(m.x + dx * 10 + px * 9, m.y + dy * 10 + py * 9);
      ctx.stroke();
    }
  }

  drawGeyser(ctx, race, time) {
    const g = race.track.def.geyser;
    if (!g) return;
    const gp = trackPointAt(race.track, g.at);
    const st = geyserState(race.track.def, time);
    const h = st.active ? 90 + Math.sin(time * 9) * 22 : 26;
    const grad = ctx.createLinearGradient(gp.x, gp.y, gp.x, gp.y - h);
    grad.addColorStop(0, 'rgba(220,240,255,0.85)');
    grad.addColorStop(1, 'rgba(220,240,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(gp.x, gp.y - h / 2, 26, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath(); ctx.arc(gp.x, gp.y, 20, 0, Math.PI * 2); ctx.fill();
    if (st.active) {
      ctx.fillStyle = '#ffdf6b';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', gp.x, gp.y - h - 12);
    }
  }

  drawAsh(ctx, race, cam, time) {
    // Ash drifts in screen space over the whole view, independent of the world.
    const W = this.cv.width, H = this.cv.height;
    ctx.fillStyle = 'rgba(205,195,185,0.45)';
    for (const a of this.ash) {
      const x = ((a.x + time * a.v) % (W + 40) + (W + 40)) % (W + 40) - 20;
      const y = ((a.y + time * a.v * 0.55) % (H + 40) + (H + 40)) % (H + 40) - 20;
      ctx.fillRect(x, y, a.s, a.s);
    }
  }

  drawCar(ctx, d, time, pulse) {
    const p = d.phys, c = d.car;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Sharp shadow, offset toward the volcano light.
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(8, 12, 35, 20, p.angle, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(p.angle);
    ctx.scale(1.35, 1.35); // v3 cars are 35% bigger on screen
    // Orange lava tint when the car runs hot / near lava.
    const hot = d.surface === 'lava' || d.lavaT > 0;
    // Body: long silhouette, 30-40% bigger than v2.
    ctx.fillStyle = hot ? '#ff8c2a' : c.color;
    ctx.beginPath();
    ctx.roundRect(-24, -13, 48, 26, 8);
    ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.roundRect(-10, -10, 20, 20, 5);
    ctx.fill();
    // Windshield + roof.
    ctx.fillStyle = 'rgba(20,30,50,0.9)';
    ctx.beginPath(); ctx.roundRect(-2, -9, 12, 18, 4); ctx.fill();
    // Wheels.
    ctx.fillStyle = '#0a0a0a';
    for (const [wx, wy] of [[-15, -14], [14, -14], [-15, 11], [14, 11]]) ctx.fillRect(wx, wy, 10, 5);
    // Brake lights flare when braking.
    if (d.braking) {
      ctx.fillStyle = '#ff2a1a';
      ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 14;
      ctx.fillRect(-26, -11, 4, 7); ctx.fillRect(-26, 4, 4, 7);
      ctx.shadowBlur = 0;
    }
    // Gold ring on the player car.
    if (d.isPlayer) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 40, 26, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // Speed lines when fast.
    if (Math.abs(p.speed) > 420) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const yy = -10 + k * 10;
        ctx.beginPath(); ctx.moveTo(-34 - k * 6, yy); ctx.lineTo(-52 - k * 6, yy); ctx.stroke();
      }
    }
    ctx.restore();
    // Name tag above rivals.
    if (!d.isPlayer) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.name, p.x, p.y - 34);
    }
  }

  drawEffects(ctx, race) {
    for (const s of race.smoke) {
      ctx.fillStyle = `rgba(220,220,225,${0.35 * (s.t / 0.7)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (1.6 - s.t), 0, Math.PI * 2); ctx.fill();
    }
    for (const s of race.sparks) {
      ctx.fillStyle = s.kind === 'lava' ? '#ffb13c' : '#ffe98a';
      ctx.beginPath(); ctx.arc(s.x + (this.rng() - 0.5) * 20, s.y + (this.rng() - 0.5) * 20, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawHud(ctx, race, ui, W, H) {
    const player = race.drivers.find((d) => d.isPlayer);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,10,16,0.72)';
    ctx.beginPath(); ctx.roundRect(14, 12, 250, 96, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, race.laps)}/${race.laps}`, 28, 44);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`POS ${player.position}/4`, 28, 72);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(fmtTime(race.time), 28, 96);
    // Speed readout, bottom right.
    ctx.fillStyle = 'rgba(10,10,16,0.72)';
    ctx.beginPath(); ctx.roundRect(W - 190, H - 76, 176, 62, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(Math.abs(player.phys.speed) * 0.32)}`, W - 62, H - 32);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#aaa';
    ctx.fillText('km/h', W - 28, H - 32);
    // Standings, top right.
    const order = [...race.drivers].sort((a, b) => b.totalProgress - a.totalProgress);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,10,16,0.72)';
    ctx.beginPath(); ctx.roundRect(W - 214, 12, 200, 30 + order.length * 24, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    order.forEach((d, i) => {
      const y = 36 + i * 24;
      ctx.fillStyle = d.car.color;
      ctx.fillRect(W - 200, y - 11, 12, 12);
      ctx.fillStyle = d.isPlayer ? '#ffd23f' : '#fff';
      ctx.fillText(`${i + 1}. ${d.name}${d.finished ? '  ' + fmtTime(d.finishTime) : ''}`, W - 182, y);
    });
    // Boost flash / near-miss callout.
    if (player.boostFlash > 0) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEAR MISS +BOOST', W / 2, 84);
    }
    if (ui && ui.banner) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ui.banner, W / 2, H / 2 - 40);
    }
    if (ui && ui.sub) {
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ui.sub, W / 2, H / 2 - 8);
    }
  }

  drawMinimap(ctx, race, W, H) {
    const s = race.track.samples;
    const mw = 168, mh = 118, ox = 14, oy = H - mh - 14;
    ctx.fillStyle = 'rgba(10,10,16,0.72)';
    ctx.beginPath(); ctx.roundRect(ox, oy, mw, mh, 10); ctx.fill();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of s) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const sc = Math.min((mw - 20) / (maxX - minX), (mh - 20) / (maxY - minY));
    const cx = ox + mw / 2, cy = oy + mh / 2;
    const X = (x) => cx + (x - (minX + maxX) / 2) * sc;
    const Y = (y) => cy + (y - (minY + maxY) / 2) * sc;
    ctx.strokeStyle = '#5a6a86';
    ctx.lineWidth = 5;
    ctx.beginPath();
    s.forEach((p, i) => { if (i === 0) ctx.moveTo(X(p.x), Y(p.y)); else ctx.lineTo(X(p.x), Y(p.y)); });
    ctx.closePath(); ctx.stroke();
    for (const d of race.drivers) {
      ctx.fillStyle = d.isPlayer ? '#ffd23f' : d.car.color;
      ctx.beginPath(); ctx.arc(X(d.phys.x), Y(d.phys.y), d.isPlayer ? 5 : 4, 0, Math.PI * 2); ctx.fill();
      if (d.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
  }
}

export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = Math.floor(t % 60), ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export { clamp, lerp };
