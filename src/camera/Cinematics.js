import { lerp, smooth, clamp } from '../utils/math.js';
import { mixView } from './ThirdPersonCamera.js';

const v = (x, y, z) => ({ x, y, z });
const mix = (a, b, k) => v(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));

/** Short, always skippable camera sequences. */
export class Cinematics {
  play(shot) { this.shot = { t: 0, in: 0, out: 0.9, ...shot }; }
  get active() { return !!this.shot; }
  get locks() { return this.shot && this.shot.lock !== false; }
  skip() { if (this.shot && this.shot.t > 0.5 && this.shot.skippable !== false) this.shot.t = Math.max(this.shot.t, this.shot.dur - this.shot.out); }
  stop() { const s = this.shot; this.shot = null; s?.done?.(); }

  /** Returns the view to use this frame: the shot, blended with gameplay at either end. */
  update(dt, play) {
    const s = this.shot; if (!s) return play;
    s.t += dt; if (s.t >= s.dur) { this.stop(); return play; }
    const view = { fov: 46, ...s.view(clamp(s.t / s.dur, 0, 1), s.t) };
    const k = Math.min(s.in ? smooth(s.t / s.in) : 1, s.out ? smooth((s.dur - s.t) / s.out) : 1);
    return k >= 1 ? view : mixView(play, view, k);
  }
}

export const shots = {
  arrival: (p, dir) => { const f = v(Math.sin(dir), 0, Math.cos(dir)), a = v(p.x - f.x * 20 + f.z * 15, p.y + 15, p.z - f.z * 20 - f.x * 15), b = v(p.x - f.x * 5.2, p.y + 2.2, p.z - f.z * 5.2); return { dur: 7.2, out: 1.4, view: (k) => { const e = smooth(k * 1.04); return { pos: mix(a, b, e), look: mix(v(p.x + f.x * 90, p.y + 10, p.z + f.z * 90), v(p.x + f.x * 6, p.y + 2.2, p.z + f.z * 6), e), fov: lerp(44, 56, e) }; } }; },
  focus: (o, p) => { const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1, pos = v(o.x + (dx / l) * 13 + dz / l * 4, o.y + 7, o.z + (dz / l) * 13 - dx / l * 4); return { dur: 2.5, in: 0.55, out: 0.6, view: (k) => ({ pos: v(pos.x, pos.y - k, pos.z), look: o, fov: 48 }) }; },
  bossIntro: (b, p) => { const big = b.kind === 'vael' ? 0.62 : 1, a0 = Math.atan2(p.x - b.x, p.z - b.z), h = b.kind === 'orrum' ? 6.2 : ({ karrion: 2.6, neris: 3.2, iskarn: 4, tharn: 5 }[b.kind] ?? 5.2); return { dur: 6.4, in: 0.8, out: 1.0, view: (k) => { const a = a0 + lerp(-0.75, 0.42, smooth(k)), r = lerp(17, 11.5, smooth(k)) * big; return { pos: v(b.x + Math.sin(a) * r, b.floorY + lerp(0.9, 2.6, k), b.z + Math.cos(a) * r), look: v(b.x, b.floorY + lerp(h * 0.5, h, smooth(k * 1.6)), b.z), fov: 50 }; } }; },
  bossDefeat: (b) => { const a0 = Math.random() * 6; return { dur: 5, in: 0.35, out: 1, view: (k) => { const a = a0 + k * 1.1, r = lerp(9, 17, smooth(k)); return { pos: v(b.x + Math.sin(a) * r, b.floorY + lerp(2, 6, k), b.z + Math.cos(a) * r), look: v(b.x, b.floorY + 2.6, b.z), fov: 50 }; } }; },
  core: (b, p, dur) => { const a0 = Math.atan2(p.x - b.cx, p.z - b.cz); return { dur, in: 0.9, out: 0, view: (k, t) => { const a = a0 + 0.55 + t * 0.055, r = 7 + 9 * smooth(t / 14); return { pos: v(b.cx + Math.sin(a) * r, b.floorY + 1.6 + 3.2 * smooth(t / 14), b.cz + Math.cos(a) * r), look: v(b.cx, b.floorY + 2.6, b.cz), fov: 48 }; } }; },
};
