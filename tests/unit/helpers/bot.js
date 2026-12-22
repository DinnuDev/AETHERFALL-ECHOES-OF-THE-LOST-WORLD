import { emptyIntent } from '../../../src/player/Player.js';
import { angleTo } from '../../../src/utils/math.js';

const DT = 1 / 60;

/**
 * Plays the real game rules with ordinary player inputs. It cannot teleport or
 * open doors; `god` only stops it dying, so a run proves a level is finishable.
 */
export class Bot {
  constructor(world, { god = true } = {}) { this.w = world; world.player.god = god; this.log = []; this.hits = 0; this.falls = 0; this.prev = {}; }
  get p() { return this.w.player; }

  tick(o = {}) {
    const i = { ...emptyIntent(), jumpHeld: true, ...o };
    this.w.step(DT, i);
    for (const e of this.w.drain()) {
      this.log.push(e.type);
      if (e.type === 'playerHurt') this.hits++;
      if (e.type === 'fall') this.falls++;
    }
  }
  wait(sec) { for (let t = 0; t < sec; t += DT) this.tick(); }
  until(fn, max = 30, o) { for (let t = 0; t < max; t += DT) { if (fn(this.w)) return true; this.tick(typeof o === 'function' ? o() : o); } throw new Error(`timed out at ${this.where()}`); }
  where() { const p = this.p; return `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) ${p.state} ${this.w.level.id}; objective: ${this.w.objective}`; }

  /** Input that walks, jumps, double-jumps and dashes toward a point. */
  steer(tx, tz, ty, sprint = false) {
    const p = this.p, ph = this.w.physics, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    const o = { mx: nx, mz: nz, sprint };
    if (d < 1.2) { o.mx *= 0.5; o.mz *= 0.5; }
    if (p.grounded) {
      const ahead = ph.groundAt(p.x + nx * 1.0, p.z + nz * 1.0, p.y + 0.45);
      const gap = !ahead || p.y - ahead.y > 1.6;
      const stuck = p.speed < 1.5 && p.wall && p.state === 'move';
      if ((gap && d > 1.2) || stuck) o.jump = true;
    } else {
      const under = ph.groundAt(p.x, p.z, p.y + 0.3), okay = under && (ty === undefined ? p.y - under.y < 5 : under.y > ty - 1.2);
      if (!okay && p.jumps < 2 && p.vy < 1) o.jump = true;
      else if (!okay && p.jumps === 2 && p.vy < -1.5 && d > 2.5) o.dash = true;
      if (okay && d < 0.8) { o.mx = 0; o.mz = 0; }
    }
    return o;
  }

  go(x, z, { r = 1.2, max = 30, sprint, y } = {}) {
    for (let t = 0; t < max; t += DT) {
      if (Math.hypot(this.p.x - x, this.p.z - z) < r && this.p.grounded && (y === undefined || Math.abs(this.p.y - y) < 1.5)) return this;
      this.tick(this.steer(x, z, y, sprint));
    }
    throw new Error(`could not reach ${x}, ${z} from ${this.where()}`);
  }
  path(...pts) { for (const [x, z, y] of pts) this.go(x, z, { y }); return this; }

  /** Wait for a moving solid to come close, hop on, and settle. */
  board(id, reach = 5.5, max = 40) {
    const s = this.w.solid[id];
    for (let t = 0; t < max; t += DT) {
      const p = this.p, d = Math.hypot(p.x - s.x, p.z - s.z);
      if (p.ground === s && d < 1.3) return this;
      const near = d < reach && Math.abs(s.y - p.y) < 2.6;
      this.tick(p.grounded && p.ground !== s && !near ? {} : this.steer(s.x, s.z, s.y));
    }
    throw new Error(`could not board ${id} from ${this.where()}`);
  }

  use(x, z, y) {
    this.go(x, z, { r: 0.9, y });
    this.tick(); this.tick({ interact: true }); this.wait(0.5);
    return this;
  }

  /** Fight whatever is alive with blade, bolts and dodges. */
  fight(max = 120) {
    for (let t = 0; t < max; t += DT) {
      const foes = this.w.enemies.filter((e) => e.alive), p = this.p;
      if (!foes.length && !this.w.arenas.some((a) => a.state === 'active')) return this;
      const e = foes.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (!e) { this.tick(); continue; }
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
      if (e.type === 'bulwark' && e.state !== 'stunned') {
        const danger = e.state === 'charge' && d < 7;
        this.tick({ mx: danger ? nz : d < 8 ? -nx : 0, mz: danger ? -nx : d < 8 ? -nz : 0, dodge: danger });
      } else if (d > 5 && p.energy > 20 && e.type !== 'bulwark') this.tick({ fire: true, mx: nx, mz: nz });
      else this.tick({ mx: nx, mz: nz, attack: d < 3.2 && Math.floor(t * 60) % 8 === 0 });
    }
    throw new Error(`fight never ended at ${this.where()}`);
  }

  arena(id, x, z) {
    const a = this.w.arenas.find((q) => q.id === id);
    this.until(() => a.state !== 'waiting', 20, () => this.steer(x, z));
    this.fight();
    if (a.state !== 'clear') throw new Error(`${id} not cleared`);
    return this;
  }

  has(id) { if (!this.w.done.has(id)) throw new Error(`${id} unsolved at ${this.where()}`); return this; }
  face(x, z) { return Math.abs(angleTo(this.p.yaw, Math.atan2(x - this.p.x, z - this.p.z))); }

  enterBoss() { const d = this.w.level.boss; this.until((w) => w.boss.state !== 'dormant', 25, () => this.steer(d.x, d.z)); this.until((w) => w.boss.active, 10); return this; }

  /** Attack an exposed core. */
  punish() {
    const b = this.w.boss, c = b.core(), p = this.p, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1;
    this.n = (this.n || 0) + 1;
    this.tick({ mx: dx / d, mz: dz / d, sprint: d > 6, attack: d < c.r + 2.4 && this.n % 8 === 0 });
  }

  finish() {
    const b = this.w.boss;
    this.until((w) => w.coreReady, 10);
    this.go(b.cx, b.cz + 3, { r: 1.6 });
    this.tick(); this.tick({ interact: true });
    if (!this.w.complete) throw new Error('core did not restore');
    return this;
  }
}
