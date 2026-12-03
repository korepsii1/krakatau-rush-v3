// DriftPhysics — a real slip-angle drift model, not a scripted slide.
// The car has a velocity vector independent of its heading. Steering rotates the
// heading; grip pulls velocity toward the heading. Low rear grip (handbrake,
// weight transfer, loose surface) lets the slip angle grow into a drift.
import { clamp, wrapAngle } from './random.js';

export class DriftPhysics {
  constructor(car) {
    this.car = car; // {accel, topSpeed, grip, drift, brake}
    this.x = 0; this.y = 0; this.angle = 0;
    this.vx = 0; this.vy = 0;
    this.slip = 0;        // slip angle (rad) — how sideways the car is travelling
    this.drifting = false;
    this.speed = 0;       // forward speed
    this.weightShift = 0; // -1 (braking, nose down) .. +1 (accelerating, squat)
  }

  reset(x, y, angle) {
    this.x = x; this.y = y; this.angle = angle;
    this.vx = 0; this.vy = 0; this.slip = 0; this.drifting = false; this.speed = 0; this.weightShift = 0;
  }

  forwardSpeed() { return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle); }
  lateralSpeed() { return -this.vx * Math.sin(this.angle) + this.vy * Math.cos(this.angle); }

  // input: {throttle 0..1, brake 0..1, steer -1..1, handbrake bool}
  // surfaceGrip: 0.28..1.0 from surfaceAt. dt in seconds.
  step(input, surfaceGrip, dt) {
    const c = this.car;
    const fwd = this.forwardSpeed();
    const lat = this.lateralSpeed();

    // --- weight transfer: hard braking throws weight forward (more front grip,
    // less rear grip => tail steps out), hard accel squats the rear.
    const targetShift = clamp(input.brake * 1.0 - input.throttle * 0.55, -1, 1);
    this.weightShift += (targetShift - this.weightShift) * Math.min(1, dt * 6);

    // --- steering: responsive at low speed, calmer at high speed, sharper when
    // weight is forward (braking into a corner).
    const spd = Math.abs(fwd);
    const steerAuthority = clamp(1.15 - spd / 620, 0.32, 1.15) * (1 + Math.max(0, -this.weightShift) * 0.25);
    const steerRate = 2.9 * steerAuthority * c.grip;
    this.angle += input.steer * steerRate * dt * clamp(spd / 60, 0, 1) * Math.sign(fwd || 1);

    // --- longitudinal forces
    let accel = input.throttle * c.accel;
    if (input.brake > 0) accel -= input.brake * c.brake;
    // drag + rolling resistance, stronger off the racing line
    accel -= fwd * 0.00042 * Math.abs(fwd) + fwd * 0.06 * (1.15 - surfaceGrip);
    if (fwd > c.topSpeed) accel -= (fwd - c.topSpeed) * 2.2;
    if (fwd < -140) accel += (-140 - fwd) * 2.0; // reverse cap
    this.vx += Math.cos(this.angle) * accel * dt;
    this.vy += Math.sin(this.angle) * accel * dt;

    // --- lateral grip: velocity is pulled toward the heading. Rear grip is what
    // holds the tail; handbrake / braking weight-shift / loose surface cut it.
    let rearGrip = 5.2 * c.grip * surfaceGrip;
    if (input.handbrake) rearGrip *= 0.22;
    rearGrip *= 1 - Math.max(0, -this.weightShift) * 0.35; // braking unloads the rear
    rearGrip *= 1 + c.drift * 0.0; // drift stat feeds the slip threshold below, not raw grip
    const latAfter = lat * Math.exp(-rearGrip * dt);
    // Recompose velocity from forward + (decayed) lateral components.
    const fwdAfter = this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
    this.vx = Math.cos(this.angle) * fwdAfter - Math.sin(this.angle) * latAfter;
    this.vy = Math.sin(this.angle) * fwdAfter + Math.cos(this.angle) * latAfter;

    // --- handbrake kick: yanks the tail out, seeds a real drift
    if (input.handbrake && spd > 120) {
      const kick = input.steer * 1.9 * dt * (0.7 + c.drift * 0.5);
      this.angle += kick;
      this.vx += -Math.sin(this.angle) * kick * spd * 0.25;
      this.vy += Math.cos(this.angle) * kick * spd * 0.25;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = this.forwardSpeed();
    const latNow = this.lateralSpeed();
    this.slip = Math.atan2(latNow, Math.abs(this.speed) + 1);
    // Drifting when the slip angle is big and the car is moving: smoke + marks.
    this.drifting = Math.abs(this.slip) > 0.16 && Math.abs(this.speed) > 130;
    return this;
  }
}

export { clamp, wrapAngle };
