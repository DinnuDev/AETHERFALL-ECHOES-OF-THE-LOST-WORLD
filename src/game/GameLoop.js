/** Fixed-step simulation with interpolated rendering: the same physics at 30, 60 or 144 Hz. */
export const STEP = 1 / 60;
export class GameLoop {
  constructor({ step, frame, now = () => performance.now(), raf = (f) => requestAnimationFrame(f) }) { Object.assign(this, { step, frame, now, raf, acc: 0, last: null, running: false, timeScale: 1 }); }
  start() { if (this.running) return; this.running = true; this.last = null; const tick = () => { if (!this.running) return; this.raf(tick); this.advance(this.now()); }; this.raf(tick); }
  stop() { this.running = false; }
  advance(t) {
    if (this.last === null) { this.last = t; return; }
    const real = (t - this.last) / 1000; this.last = t;
    const dt = Math.min(real, 0.1) * this.timeScale; this.acc += dt; let n = 0;
    while (this.acc >= STEP - 1e-9 && n < 6) { this.step(STEP, n === 0); this.acc -= STEP; n++; }
    if (n === 6) this.acc = 0; // never spiral after a long stall
    this.frame(dt, Math.max(0, Math.min(1, this.acc / STEP)), real);
  }
}
