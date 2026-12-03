// Engine sound — two detuned WebAudio oscillators whose pitch follows speed.
// No audio files, no network. M toggles mute.
export class EngineAudio {
  constructor() {
    this.ctx = null; this.osc1 = null; this.osc2 = null; this.gain = null;
    this.muted = false; this.started = false;
  }
  ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      this.gain = this.ctx.createGain();
      this.osc1.type = 'sawtooth'; this.osc2.type = 'square';
      this.osc2.detune.value = 8;
      this.gain.gain.value = 0.0;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 900;
      this.osc1.connect(filt); this.osc2.connect(filt);
      filt.connect(this.gain); this.gain.connect(this.ctx.destination);
      this.osc1.start(); this.osc2.start();
      this.started = true;
    } catch (e) { /* audio unavailable — game still runs */ }
  }
  update(speed, throttle) {
    if (!this.ctx || this.muted) { if (this.gain) this.gain.gain.value = 0; return; }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const f = 55 + Math.abs(speed) * 0.32 + throttle * 22;
    this.osc1.frequency.value = f;
    this.osc2.frequency.value = f * 0.5;
    this.gain.gain.value = 0.035 + throttle * 0.03;
  }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
