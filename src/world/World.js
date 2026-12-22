import { PhysicsManager } from '../physics/PhysicsManager.js';
import { CombatSystem } from '../combat/CombatSystem.js';
import { Enemy } from '../combat/Enemy.js';
import { Orrum } from '../combat/bosses/Orrum.js';
import { Karrion } from '../combat/bosses/Karrion.js';
import { Vael } from '../combat/bosses/Vael.js';
import { Player, emptyIntent } from '../player/Player.js';
import { makeRng, angleTo, clamp, pointSegment } from '../utils/math.js';

import { Neris } from '../combat/bosses/Neris.js';
import { Iskarn } from '../combat/bosses/Iskarn.js';
import { Tharn } from '../combat/bosses/Tharn.js';

const BOSSES = { neris: Neris, iskarn: Iskarn, tharn: Tharn, orrum: Orrum, karrion: Karrion, vael: Vael };
const ATTACKING = new Set(['wind', 'pounce', 'charge', 'fade', 'slash']);
/** What each challenge setting changes: damage taken, damage dealt to bosses, and how much time bosses give you. */
export const CHALLENGE = { story: { damageScale: 0.4, might: 1.7, ease: 1.7 }, normal: { damageScale: 0.7, might: 1.25, ease: 1.35 }, hard: { damageScale: 1.15, might: 1, ease: 1 } };
const HEAL = 14;
export const DIR = Math.PI / 4;

/**
 * One level in play: owns the player, enemies, mechanisms and boss, and turns
 * what happens into events. It has no idea a renderer, speaker or DOM exists,
 * so the whole game can be simulated in a unit test.
 */
export class World {
  constructor(level, { snapshot = null, upgrades = {}, skills = {}, bank = 0, seed = 7, damageScale = 1 } = {}) {
    this.level = level;
    this.rng = makeRng(seed);
    Object.assign(this, { damageScale, might: 1, ease: 1, tries: 0, skills: { ...skills }, bank });
    this.time = 0;
    this.events = [];
    this.upgrades = { ...upgrades };
    this.updrafts = level.updrafts.map((u) => ({ active: true, ...u }));
    this.physics = new PhysicsManager(level.solids);
    this.solid = Object.fromEntries(level.solids.filter((s) => s.id).map((s) => [s.id, s]));
    this.combat = new CombatSystem(this);
    this.enemies = [];
    this.drops = [];
    this.switches = level.switches.map((s) => ({ on: false, t: 0, flash: 0, ...s }));
    this.puzzles = level.puzzles.map((p) => ({ solved: false, progress: 0, ...p }));
    this.arenas = level.arenas.map((a) => ({ state: 'waiting', wave: 0, ...a }));
    this.fragments = level.fragments.map((f) => ({ taken: false, ...f }));
    this.upgradeItems = level.upgrades.map((u) => ({ taken: !!upgrades[u.kind], ...u }));
    this.done = new Set(snapshot?.done || []);
    this.collected = new Set(snapshot?.collected || []);
    this.fragmentCount = snapshot?.fragments || 0;
    this.checkpoint = clamp(snapshot?.checkpoint ?? 0, 0, level.checkpoints.length - 1);
    this.fragments.forEach((f) => { f.taken = this.collected.has(f.id); });
    for (const p of this.puzzles) if (this.done.has(p.id)) this.solve(p, true);
    for (const a of this.arenas) if (this.done.has(a.id)) { a.state = 'clear'; this.apply(a.open, true); }
    this.player = new Player(this.spawnPoint(), this.upgrades, this.skills);
    this.coreReady = false; this.complete = false; this.prompt = null; this.falls = 0; this.deaths = 0;
    this.spawnBoss();
    this.objective = level.objective;
    for (const t of level.triggers) if (this.done.has(t.id) && t.objective) this.objective = t.objective;
    for (const p of this.puzzles) if (p.type === 'beam') this.traceBeam(p);
  }

  challenge(name) { Object.assign(this, CHALLENGE[name] || CHALLENGE.normal); }
  /** Each defeat by a boss makes the next attempt a little kinder, up to five times. */
  get mercy() { return this.boss?.active ? 1 - 0.08 * Math.min(5, this.tries) : 1; }
  /** Ranks or relics changed: apply them without losing the health already there. */
  learn(skills, bank) { const p = this.player, was = p.maxHp, winds = p.winds; this.skills = skills; this.bank = bank; p.applyUpgrades(this.upgrades, skills); p.hp += p.maxHp - was; p.wind += p.winds - winds; }

  emit(type, data = {}) { this.events.push({ ...data, foe: data.type, type }); }
  drain() { const e = this.events; this.events = []; return e; }
  spawnPoint() { return this.level.checkpoints[this.checkpoint]; }

  snapshot() {
    return { level: this.level.id, checkpoint: this.checkpoint, done: [...this.done], collected: [...this.collected], fragments: this.fragmentCount };
  }

  spawnBoss() {
    if (this.bossSolids) this.physics.solids = this.physics.solids.filter((s) => !this.bossSolids.includes(s));
    if (this.bossDrafts) this.updrafts = this.updrafts.filter((u) => !this.bossDrafts.includes(u));
    const n = this.physics.solids.length, u = this.updrafts.length, d = this.level.boss;
    this.boss = new BOSSES[d.kind](this, d);
    this.bossSolids = this.physics.solids.slice(n); this.bossDrafts = this.updrafts.slice(u);
    this.level.bossBarriers?.forEach((id) => { this.solid[id].active = false; });
    this.emit('bossSpawn', { boss: this.boss });
  }

  // ---- queries -----------------------------------------------------------
  targets() {
    const out = [];
    for (const e of this.enemies) if (e.alive && e.state !== 'fade') out.push(e.target());
    out.push(...this.boss.targets());
    for (const s of this.switches) if (s.kind === 'crystal' && !s.on) out.push({ id: s.id, x: s.x, y: s.y + 1.2, z: s.z, r: 0.7, ry: 1.2, sw: s, hit: () => this.flip(s) });
    return out;
  }

  aimAssist(p, range, cone, ranged = false) {
    let best = null, score = Infinity;
    for (const t of this.targets()) {
      if (t.sw && !ranged) continue;
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) - t.r;
      if (d > range || (!ranged && Math.abs(t.y - p.y - 1) > 3)) continue;
      const a = Math.abs(angleTo(p.yaw, Math.atan2(dx, dz)));
      if (a > cone && !(d < 2.2 && !ranged)) continue;
      const s = d + a * (ranged ? 14 : 3);
      if (s < score) { score = s; best = t; }
    }
    return best;
  }

  updraftAt(b) {
    for (const u of this.updrafts) if (u.active && b.y >= u.y0 && b.y < u.y1 && Math.hypot(b.x - u.x, b.z - u.z) < u.r) return u;
    return false;
  }

  hazardNear(x, y, z, m) {
    return this.level.hazards.some((h) => h.type === 'zone' && Math.hypot(h.x - x, h.z - z) < h.r + m && Math.abs(h.y - y) < 3);
  }

  takeAttackToken(e) {
    return this.enemies.reduce((n, o) => n + (o !== e && o.alive && ATTACKING.has(o.state) ? 1 : 0), 0) < 2;
  }

  interactables() {
    const list = [];
    for (const s of this.switches) {
      const p = this.puzzles.find((q) => q.inputs?.includes(s.id));
      if (p?.solved || (s.on && p?.type !== 'lights')) continue;
      list.push({ x: s.x, y: s.y + 1, z: s.z, label: s.label || 'Activate', use: () => this.flip(s) });
    }
    for (const p of this.puzzles) {
      if (p.type !== 'beam' || p.solved) continue;
      for (const m of p.prisms) list.push({ x: m.x, y: m.y + 1, z: m.z, label: 'Turn the prism', use: () => { m.dir = (m.dir + 1) % 8; this.emit('prism', { x: m.x, y: m.y + 1, z: m.z }); this.traceBeam(p); } });
    }
    for (const l of this.level.lore) list.push({ x: l.x, y: l.y + 1, z: l.z, label: this.done.has(l.id) ? 'Listen again' : 'Listen to the echo', use: () => { this.done.add(l.id); this.emit('lore', { lore: l }); } });
    list.push(...this.boss.interactables());
    if (this.coreReady && !this.complete) list.push({ x: this.boss.cx, y: this.boss.floorY + 1, z: this.boss.cz, range: 4.2, label: 'Restore the core', use: () => this.finish() });
    return list;
  }

  nearestInteract(p) {
    let best = null, bd = Infinity;
    for (const i of this.interactables()) {
      const d = Math.hypot(i.x - p.x, i.z - p.z);
      if (d < (i.range || 2.7) && Math.abs(i.y - p.y - 1) < 2.2 && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  interact(p) {
    const i = this.nearestInteract(p);
    if (!i) return false;
    i.use();
    return true;
  }

  finish() {
    this.complete = true;
    this.player.set('victory');
    this.emit('coreRestored', { x: this.boss.cx, y: this.boss.floorY, z: this.boss.cz });
  }

  // ---- mechanisms --------------------------------------------------------
  /** Outcome of a puzzle or arena: raise bridges, drop barriers, start machinery. */
  apply(o, instant = false) {
    if (!o) return;
    for (const id of o.raise || []) { const s = this.solid[id]; s.active = true; s.appear = instant ? -100 : this.time; }
    for (const id of o.drop || []) { const s = this.solid[id]; s.active = false; s.vanish = instant ? -100 : this.time; }
    for (const id of o.start || []) { const s = this.solid[id]; s.unlocked = true; s.frozen = false; }
    for (const u of o.updrafts || []) this.updrafts.filter((d) => d.id === u).forEach((d) => { d.active = true; });
    if (!instant && (o.raise || o.drop || o.start)) {
      const s = this.solid[(o.raise || o.drop || o.start)[0]];
      this.emit('mechanism', { x: s.x, y: s.y, z: s.z });
    }
  }

  solve(p, instant = false) {
    p.solved = true; this.done.add(p.id);
    this.switches.filter((s) => p.inputs?.includes(s.id)).forEach((s) => { s.on = true; });
    if (p.type === 'beam' && instant && p.answer) p.prisms.forEach((m, i) => { m.dir = p.answer[i]; });
    this.apply(p.open, instant);
    if (!instant) { this.emit('puzzleSolved', { id: p.id, focus: p.focus }); if (p.objective) this.setObjective(p.objective); if (p.say) this.emit('say', { lines: p.say }); }
  }

  flip(s) {
    const p = this.puzzles.find((q) => q.inputs?.includes(s.id));
    if (p?.solved || s.flash > 0.25) return;
    s.flash = 0.4;
    if (p?.type === 'lights') {
      const i = p.inputs.indexOf(s.id);
      for (const j of p.wires[i]) { const o = this.switches.find((q) => q.id === p.inputs[j]); o.on = !o.on; }
    } else {
      if (s.on) return;
      s.on = true; s.t = p?.window || 0;
    }
    this.emit('switch', { x: s.x, y: s.y + 1, z: s.z, on: s.on });
    if (!p) return;
    if (p.type === 'sequence') {
      if (p.order[p.progress] === s.id) { if (++p.progress === p.order.length) this.solve(p); } else {
        p.progress = 0;
        for (const id of p.inputs) this.switches.find((q) => q.id === id).on = false;
        this.emit('puzzleFail', { x: s.x, y: s.y, z: s.z });
      }
      return;
    }
    const ins = this.switches.filter((q) => p.inputs.includes(q.id));
    p.progress = ins.filter((q) => q.on).length;
    if (ins.every((q) => q.on)) this.solve(p);
  }

  /** Follow light from the emitter through every prism it meets. */
  traceBeam(p) {
    const path = [{ x: p.emitter.x, y: p.y, z: p.emitter.z }];
    let { x, z, dir } = p.emitter, from = null, hit = false;
    const seen = new Set();
    for (let n = 0; n < 8; n++) {
      const sx = Math.sin(dir * DIR), sz = Math.cos(dir * DIR), L = p.range || 40;
      let best = null, bt = 1;
      for (const o of [...p.prisms, p.receptor]) {
        if (o === from) continue;
        const k = pointSegment(o.x, o.z, x, z, x + sx * L, z + sz * L);
        if (k.d < 0.8 && k.t > 0.01 && k.t < bt) { bt = k.t; best = o; }
      }
      if (!best) { path.push({ x: x + sx * L, y: p.y, z: z + sz * L, open: true }); break; }
      path.push({ x: best.x, y: p.y, z: best.z });
      if (best === p.receptor) { hit = true; break; }
      if (seen.has(best)) break;
      seen.add(best); from = best; x = best.x; z = best.z; dir = best.dir;
    }
    p.path = path; p.pathVersion = (p.pathVersion || 0) + 1;
    if (hit && !p.solved) this.solve(p);
    return hit;
  }

  setObjective(text) { if (text !== this.objective) { this.objective = text; this.emit('objective', { text }); } }

  dropFragments(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * 6.28;
      this.drops.push({ id: `d${this.time.toFixed(3)}_${i}`, x, y, z, vx: Math.cos(a) * 3.4, vy: 5.5 + this.rng() * 2, vz: Math.sin(a) * 3.4, floor: y - 0.8, age: 0, taken: false });
    }
  }

  /** Green orbs. They wait on the ground until Kael needs them. */
  dropHealth(x, y, z, n = 1) {
    if (this.drops.length > 40) return;
    const g = this.physics.groundAt(x, z, y + 1), floor = g && y - g.y < 6 ? g.y : y - 0.8;
    for (let i = 0; i < n; i++) { const a = this.rng() * 6.28; this.drops.push({ kind: 'health', x, y, z, vx: Math.cos(a) * 2.6, vy: 5 + this.rng() * 2, vz: Math.sin(a) * 2.6, floor, age: 0, taken: false }); }
  }

  // ---- step --------------------------------------------------------------
  step(dt, intent = emptyIntent()) {
    this.time += dt;
    const p = this.player;
    const locked = this.boss.state === 'intro' || this.complete;
    if (locked) intent = { ...emptyIntent(), aim: intent.aim };
    this.stepHazards(dt);
    this.physics.update(this.time, dt);
    p.step(dt, intent, this);
    for (const e of this.enemies) if (e.alive && !locked) e.step(dt);
    if (this.enemies.some((e) => !e.alive)) this.enemies = this.enemies.filter((e) => e.alive);
    this.boss.step(dt);
    this.combat.step(dt);
    this.stepPickups(dt);
    this.stepMechanisms(dt);
    this.stepProgress();
    this.prompt = locked || p.dead ? null : this.nearestInteract(p);
    const base = p.ground ? p.y : p.safe.y;
    if (p.y < Math.min(this.level.killY, base - 26) || p.y < p.safe.y - 30) this.fall();
  }

  fall() {
    const p = this.player;
    if (p.dead) return;
    this.falls++;
    p.hp = p.god ? p.hp : Math.max(0, p.hp - 12 * this.damageScale);
    if (p.hp <= 0 && !p.rally(this)) { p.set('dead'); p.y = this.level.killY + 5; p.vy = 0; p.x = p.safe.x; p.z = p.safe.z; p.y = p.safe.y; this.emit('playerDeath', { x: p.x, y: p.y, z: p.z, fell: true }); return; }
    Object.assign(p, { x: p.safe.x, y: p.safe.y + 0.05, z: p.safe.z, vx: 0, vy: 0, vz: 0, grounded: false, ground: null, invuln: 1.6 });
    p.set('move');
    this.emit('fall', { x: p.x, y: p.y, z: p.z });
  }

  /** After defeat: back to the last checkpoint with unfinished fights reset. */
  respawn() {
    this.deaths++;
    this.combat.clear(); this.enemies = []; this.drops = [];
    for (const a of this.arenas) if (a.state === 'active') { a.state = 'waiting'; a.wave = 0; (a.barriers || []).forEach((id) => { this.solid[id].active = !!a.gate?.includes(id); }); }
    if (this.boss.alive && this.boss.state !== 'dormant') { if (this.boss.state !== 'intro') this.tries++; this.spawnBoss(); }
    const { x, y, z, yaw } = this.spawnPoint();
    const energyMax = this.player.maxEnergy;
    this.player = Object.assign(new Player({ x, y, z, yaw }, this.upgrades, this.skills), { energy: energyMax, invuln: 1.5, god: this.player.god });
    this.emit('respawn', { x, y, z });
  }

  stepHazards(dt) {
    const p = this.player, t = this.time;
    for (const s of this.level.solids) {
      if (!s.crumble) continue;
      if (s.active) {
        if (p.ground === s && p.grounded && !s.crack) { s.crack = 1e-6; this.emit('crumble', { x: s.x, y: s.y, z: s.z }); }
        if (s.crack) { s.crack += dt; if (s.crack > s.crumble) { s.active = false; s.gone = 3.2; s.crack = 0; s.vanish = t; } }
      } else if ((s.gone -= dt) <= 0) { s.active = true; s.appear = t; }
    }
    for (const h of this.level.hazards) {
      if (h.type === 'crusher') {
        const s = this.solid[h.solid], k = ((t / h.period + (h.phase || 0)) % 1 + 1) % 1;
        // raised 55% · slam 5% · hold 15% · rise 25%
        const open = k < 0.55 ? 1 : k < 0.6 ? 1 - (k - 0.55) / 0.05 : k < 0.75 ? 0 : (k - 0.75) / 0.25;
        const falling = k >= 0.55 && k < 0.61;
        h.warn = k > 0.42 && k < 0.55;
        s.y = h.floor + s.h + 0.03 + open * h.lift;
        if (falling && Math.abs(p.x - s.x) < s.hx + p.r * 0.5 && Math.abs(p.z - s.z) < s.hz + p.r * 0.5 && p.y + p.h > s.y - s.h && p.y < h.floor + 3) p.damage(26, { x: s.x + (p.x > s.x ? -1 : 1), z: p.z }, this);
        if (k >= 0.6 && h.lastK < 0.6) this.emit('crusher', { x: s.x, y: h.floor, z: s.z });
        h.lastK = k;
      } else if (h.type === 'laser') {
        h.angle = (h.a0 || 0) + h.speed * t;
        for (let i = 0; i < h.arms; i++) {
          const a = h.angle + (i / h.arms) * Math.PI * 2;
          if (p.y < h.y + 0.12 && p.y + p.h > h.y && pointSegment(p.x, p.z, h.x + Math.sin(a) * 0.8, h.z + Math.cos(a) * 0.8, h.x + Math.sin(a) * h.len, h.z + Math.cos(a) * h.len).d < 0.16 + p.r * 0.6) p.damage(16, h, this);
        }
      } else if (h.type === 'zone') {
        if (Math.hypot(p.x - h.x, p.z - h.z) < h.r && p.y < h.y + 0.5 && p.y > h.y - 1.5) p.damage(h.dmg || 12, h, this);
      } else if (h.type === 'strikes') {
        if (Math.abs(p.x - h.x) < h.hx && Math.abs(p.z - h.z) < h.hz && Math.abs(p.y - h.y) < 7) {
          h.t = (h.t ?? 1) - dt;
          if (h.t <= 0) {
            h.t = h.period * (0.8 + this.rng() * 0.4);
            const x = p.x + p.vx * 0.55 + (this.rng() - 0.5) * 2, z = p.z + p.vz * 0.55 + (this.rng() - 0.5) * 2;
            const g = this.physics.groundAt(x, z, p.y + 3);
            if (g) this.combat.telegraph({ shape: 'circle', x, y: g.y, z, r: 2.3, dur: 0.95, done: () => { this.emit('lightning', { x, y: g.y, z }); this.combat.blast(x, g.y, z, 2.3, 18, { silent: true }); } });
          }
        }
      }
    }
  }

  stepPickups(dt) {
    const p = this.player;
    if (p.dead) return;
    const cy = p.y + 0.95;
    const take = (f, value) => {
      f.taken = true; this.fragmentCount += value; this.bank += value; p.energy = Math.min(p.maxEnergy, p.energy + 6); p.heal(2);
      this.emit('fragment', { x: f.x, y: f.y, z: f.z, total: this.fragmentCount });
    };
    for (const f of this.fragments) {
      if (f.taken) continue;
      const dx = p.x - f.x, dy = cy - f.y, dz = p.z - f.z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1.25) { this.collected.add(f.id); take(f, 1); } else if (d < 3.4) { const k = (12 * dt) / d; f.x += dx * k; f.y += dy * k; f.z += dz * k; }
    }
    for (const f of this.drops) {
      f.age += dt;
      if (f.age < 0.7) { f.vy -= 20 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y = Math.max(f.floor + 0.6, f.y + f.vy * dt); continue; }
      const dx = p.x - f.x, dy = cy - f.y, dz = p.z - f.z, d = Math.hypot(dx, dy, dz) || 1;
      if (f.kind === 'health') { if (p.hp >= p.maxHp) continue; if (d < 1.2) { f.taken = true; const n = Math.round(HEAL * p.mend); p.heal(n); this.emit('heal', { x: f.x, y: f.y, z: f.z, n }); continue; } }
      if (d < 1.2) take(f, 1); else if (d < 9) { const k = Math.min(1, (16 * dt) / d); f.x += dx * k; f.y += dy * k; f.z += dz * k; }
    }
    if (this.drops.length && this.drops.some((f) => f.taken)) this.drops = this.drops.filter((f) => !f.taken);
    for (const u of this.upgradeItems) {
      if (u.taken || Math.hypot(p.x - u.x, cy - u.y - 1, p.z - u.z) > 1.7) continue;
      u.taken = true; this.upgrades[u.kind] = true; this.collected.add(u.id);
      p.applyUpgrades(this.upgrades, this.skills); p.hp = p.maxHp; p.energy = p.maxEnergy;
      this.emit('upgrade', { kind: u.kind, x: u.x, y: u.y, z: u.z });
    }
  }

  stepMechanisms(dt) {
    const pl = this.player;
    // Lifts wait for a passenger, and come back down for anyone left below.
    for (const s of this.physics.movers) if (s.liftTo !== undefined && s.unlocked) s.raised = pl.ground === s || pl.y > s.base.y + s.liftTo - 1.5;
    for (const s of this.switches) {
      s.flash = Math.max(0, s.flash - dt);
      if (s.on && s.t > 0) {
        s.t -= dt;
        const p = this.puzzles.find((q) => q.inputs?.includes(s.id));
        if (p?.type === 'timed' && !p.solved && s.t <= 0) { s.on = false; p.progress = Math.max(0, p.progress - 1); this.emit('switchOff', { x: s.x, y: s.y, z: s.z }); }
      }
    }
  }

  stepProgress() {
    const p = this.player, L = this.level;
    if (p.dead) return;
    for (let i = this.checkpoint + 1; i < L.checkpoints.length; i++) {
      const c = L.checkpoints[i];
      if (Math.hypot(p.x - c.x, p.z - c.z) < (c.r || 3.6) && Math.abs(p.y - c.y) < 3) {
        this.checkpoint = i; p.hp = p.maxHp; p.energy = p.maxEnergy; p.wind = p.winds;
        this.emit('checkpoint', { x: c.x, y: c.y, z: c.z, index: i });
      }
    }
    for (const t of L.triggers) {
      if (this.done.has(t.id) || Math.hypot(p.x - t.x, p.z - t.z) > t.r || (t.y !== undefined && Math.abs(p.y - t.y) > 8)) continue;
      this.done.add(t.id);
      if (t.objective) this.setObjective(t.objective);
      if (t.say) this.emit('say', { lines: t.say });
      if (t.hint) this.emit('hint', { text: t.hint, key: t.key });
    }
    for (const a of this.arenas) {
      if (a.state === 'waiting' && Math.hypot(p.x - a.x, p.z - a.z) < a.r && Math.abs(p.y - a.y) < 4) {
        a.state = 'active'; a.wave = 0; (a.barriers || []).forEach((id) => { this.solid[id].active = true; this.solid[id].appear = this.time; });
        this.spawnWave(a); this.emit('arenaStart', { id: a.id });
      } else if (a.state === 'active' && !this.enemies.length) {
        if (++a.wave < a.waves.length) this.spawnWave(a);
        else { a.state = 'clear'; this.done.add(a.id); this.apply(a.open); if (a.objective) this.setObjective(a.objective); this.emit('arenaClear', { id: a.id }); if (a.say) this.emit('say', { lines: a.say }); }
      }
    }
    const b = this.boss, d = L.boss;
    if (b.state === 'dormant' && Math.hypot(p.x - d.x, p.z - d.z) < d.trigger && Math.abs(p.y - d.y) < 3) {
      L.bossBarriers?.forEach((id) => { this.solid[id].active = true; this.solid[id].appear = this.time; });
      b.begin(); this.setObjective(d.objective);
    }
    if (b.state === 'intro' && b.t > 6.2) b.endIntro();
    if (b.state === 'dying' && b.t > 4.6 && !this.coreReady) { this.coreReady = true; this.setObjective('Restore the energy core'); this.emit('coreReady', { x: b.cx, y: b.floorY, z: b.cz }); }
  }

  spawnWave(a) {
    for (const e of a.waves[a.wave]) {
      const g = this.physics.groundAt(e.x, e.z, a.y + 3);
      const en = new Enemy(e.type, e.x, g ? g.y : a.y, e.z, this, { yaw: Math.atan2(this.player.x - e.x, this.player.z - e.z) });
      this.enemies.push(en);
      this.emit('enemySpawn', { x: en.x, y: en.y, z: en.z, enemy: en });
    }
  }
}
