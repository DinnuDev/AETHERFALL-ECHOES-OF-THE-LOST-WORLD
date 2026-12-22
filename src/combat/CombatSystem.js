import { angleTo, pointSegment } from '../utils/math.js';

const MAX_SHOTS = 96;

/** Projectiles, blade sweeps, shockwaves, telegraphs and lingering hazards. */
export class CombatSystem {
  constructor(world) {
    this.world = world;
    this.shots = Array.from({ length: MAX_SHOTS }, () => ({ live: false })); // pooled: never reallocated in play
    this.waves = [];
    this.telegraphs = [];
    this.pools = [];
  }

  spawn(o) {
    const s = this.shots.find((p) => !p.live);
    if (!s) return null;
    Object.assign(s, { homing: 0, deflectable: true, spin: 0, age: 0, wait: 0, owner: null, deflected: false, radius: 0 }, o, { live: true });
    return s;
  }

  /** A warning drawn on the ground before an attack lands. */
  telegraph(o) {
    const t = { t: 0, ...o };
    this.telegraphs.push(t);
    return t;
  }

  /** Expanding ground ring; jump over it. */
  wave(o) {
    const w = { r: 1, speed: 12, max: 26, thick: 1, dmg: 20, height: 0.9, hit: false, ...o };
    this.waves.push(w);
    this.world.emit('wave', w);
    return w;
  }

  pool(o) { this.pools.push({ t: 0, life: 6, r: 2.2, dmg: 12, ...o }); }

  blast(x, y, z, r, dmg, o = {}) {
    const p = this.world.player;
    this.world.emit('blast', { x, y, z, r, ...o });
    if (Math.hypot(p.x - x, p.z - z) < r + p.r * 0.5 && Math.abs(p.y - y) < (o.high || 2.6)) return p.damage(dmg, { x, z }, this.world);
    return false;
  }

  clear() { this.shots.forEach((s) => { s.live = false; }); this.waves.length = 0; this.telegraphs.length = 0; this.pools.length = 0; }

  bladeSweep(p, c) {
    const w = this.world, reach = 2.5 + (c.heavy ? 0.5 : 0);
    for (const t of w.targets()) {
      if (p.hitSet.has(t.id)) continue;
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > reach + t.r || Math.abs(t.y - (p.y + 1)) > 1.7 + (t.ry ?? t.r)) continue;
      if (d > t.r + 0.6 && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > 1.35) continue;
      p.hitSet.add(t.id);
      t.hit(c.dmg * p.power, { x: p.x, z: p.z, melee: true, heavy: !!c.heavy });
    }
    // The blade also turns hostile energy around.
    for (const s of this.shots) {
      if (!s.live || s.team === 'player' || !s.deflectable || s.wait > 0) continue;
      const dx = s.x - p.x, dz = s.z - p.z;
      if (Math.hypot(dx, dz) > 3.1 || Math.abs(s.y - p.y - 1.1) > 1.9) continue;
      if (Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) > 1.7) continue;
      this.deflect(s);
    }
  }

  deflect(s) {
    const o = s.owner, sp = Math.max(24, Math.hypot(s.vx, s.vy, s.vz) * 1.6);
    const tx = o ? o.x : s.x - s.vx, ty = o ? (o.aimY ?? o.y + 1.2) : s.y, tz = o ? o.z : s.z - s.vz;
    const l = Math.hypot(tx - s.x, ty - s.y, tz - s.z) || 1;
    s.vx = ((tx - s.x) / l) * sp; s.vy = ((ty - s.y) / l) * sp; s.vz = ((tz - s.z) / l) * sp;
    s.team = 'player'; s.deflected = true; s.homing = 0; s.life = 3; s.dmg *= 2.2;
    this.world.emit('deflect', { x: s.x, y: s.y, z: s.z });
  }

  step(dt) {
    const w = this.world, p = w.player;
    for (const s of this.shots) {
      if (!s.live) continue;
      s.age += dt;
      if (s.wait > 0) { s.wait -= dt; if (s.owner && s.hang) { s.x = s.owner.x + s.hang[0]; s.y = s.owner.y + s.hang[1]; s.z = s.owner.z + s.hang[2]; } if (s.wait <= 0 && s.release) s.release(s); continue; }
      if ((s.life -= dt) <= 0) { this.pop(s); continue; }
      const target = s.team === 'player' ? (s.deflected ? s.owner : null) : p;
      if (target && (s.homing || s.deflected)) {
        const ty = s.deflected ? (target.aimY ?? target.y + 1.2) : target.y + 1.1;
        const l = Math.hypot(target.x - s.x, ty - s.y, target.z - s.z) || 1, sp = Math.hypot(s.vx, s.vy, s.vz);
        const k = Math.min(1, (s.deflected ? 14 : s.homing) * dt);
        s.vx += (((target.x - s.x) / l) * sp - s.vx) * k; s.vy += (((ty - s.y) / l) * sp - s.vy) * k; s.vz += (((target.z - s.z) / l) * sp - s.vz) * k;
      }
      if (s.gravity) s.vy -= s.gravity * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.team === 'player') {
        let hit = false;
        for (const t of w.targets()) {
          if (Math.hypot(t.x - s.x, t.z - s.z) < t.r + s.r && Math.abs(t.y - s.y) < (t.ry ?? t.r) + s.r) {
            t.hit(s.dmg, { x: s.x - s.vx, z: s.z - s.vz, bolt: !s.deflected, deflected: s.deflected }); hit = true; break;
          }
        }
        if (hit) { this.pop(s); continue; }
      } else if (Math.hypot(p.x - s.x, p.z - s.z) < p.r + s.r && Math.abs(p.y + 0.95 - s.y) < 0.95 + s.r) {
        if (p.invuln <= 0 || p.state === 'hurt') { p.damage(s.dmg, { x: s.x - s.vx, z: s.z - s.vz }, w); this.pop(s); continue; }
      }
      if (s.age > 0.05 && w.physics.blockedAt(s.x, s.y, s.z, 0, s.ignore)) this.pop(s);
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const v = this.waves[i];
      v.r += v.speed * dt;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      if (!v.hit && Math.abs(d - v.r) < v.thick * 0.5 + p.r * 0.5 && p.y < v.y + v.height && p.y > v.y - 1.5) {
        if (p.damage(v.dmg, v, w)) v.hit = true;
      }
      if (v.r > v.max) this.waves.splice(i, 1);
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const g = this.telegraphs[i];
      g.t += dt;
      if (g.t >= g.dur || g.cancel) { this.telegraphs.splice(i, 1); if (!g.cancel) g.done?.(g); }
    }

    for (let i = this.pools.length - 1; i >= 0; i--) {
      const q = this.pools[i];
      q.t += dt;
      if (q.t > q.life) { this.pools.splice(i, 1); continue; }
      if (q.t > 0.25 && p.grounded && Math.hypot(p.x - q.x, p.z - q.z) < q.r && Math.abs(p.y - q.y) < 1) p.damage(q.dmg, q, w);
    }
  }

  pop(s) { s.live = false; this.world.emit('shotPop', { x: s.x, y: s.y, z: s.z, team: s.team, kind: s.kind }); }

  /** Does a ray on the ground plane (as a segment) touch the player? */
  lineHits(ax, az, bx, bz, half, yMin, yMax) {
    const p = this.world.player;
    return pointSegment(p.x, p.z, ax, az, bx, bz).d < half + p.r * 0.6 && p.y < yMax && p.y + p.h > yMin;
  }
}
