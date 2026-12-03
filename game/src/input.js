// Keyboard + mouse input. Arrows/WASD drive, Space handbrake, P pause, M mute.
export class Input {
  constructor() {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    this.onKey = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.key) && this.onKey) this.onKey(e.key);
      this.keys.add(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key));
    window.addEventListener('mousemove', (e) => {
      const r = e.target.getBoundingClientRect ? e.target.getBoundingClientRect() : { left: 0, top: 0 };
      this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
    });
    window.addEventListener('mousedown', () => { this.mouse.clicked = true; });
  }

  drive() {
    const k = this.keys;
    const up = k.has('ArrowUp') || k.has('w') || k.has('W');
    const down = k.has('ArrowDown') || k.has('s') || k.has('S');
    const left = k.has('ArrowLeft') || k.has('a') || k.has('A');
    const right = k.has('ArrowRight') || k.has('d') || k.has('D');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: k.has(' ') || k.has('Spacebar'),
    };
  }

  consumeClick() {
    const c = this.mouse.clicked;
    this.mouse.clicked = false;
    return c ? { x: this.mouse.x, y: this.mouse.y } : null;
  }
}
