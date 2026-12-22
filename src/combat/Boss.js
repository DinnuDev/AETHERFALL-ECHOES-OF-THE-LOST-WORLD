let uid = 0;

/**
 * Shared boss skeleton: phases with health floors, exposed windows, intro and
 * defeat. Damage only lands while the core is exposed, so every phase has to
 * be earned through that boss's own mechanic.
 */
export class Boss {
  constructor(world, def, spec) {
    Object.assign(this, {
      id: `b${++uid}`, world, def, name: spec.name, title: spec.title, kind: spec.kind,
      maxHp: spec.hp, hp: spec.hp, phases: spec.phases, phase: 1, state: 'dormant', t: 0,
      x: def.x, y: def.y, z: def.z, yaw: def.yaw ?? 0, cx: def.x, cz: def.z, floorY: def.y,
      flash: 0, step_: 0, exposed: false, exposeTime: 7.5, alive: true,
    });
  }

  set(s) { this.state = s; this.t = 0; }
  get active() { return this.alive && this.state !== 'dormant' && this.state !== 'intro'; }
  /** Health may not fall past this until the phase turns over. */
  get floor() { return this.maxHp * (1 - this.phase / this.phases); }

  begin() { this.set('intro'); this.world.emit('bossIntro', { boss: this }); }
  endIntro() { if (this.state === 'intro') { this.set('idle'); this.world.emit('bossStart', { boss: this }); } }

  expose(sec = this.exposeTime) {
    this.exposed = true; this.exposeLeft = sec; this.set('exposed');
    this.world.emit('bossExposed', { boss: this });
  }

  hurt(dmg, src) {
    const w = this.world;
    if (!this.alive) return;
    const c = this.core();
    if (!this.exposed) { w.emit('clang', { x: c.x, y: c.y, z: c.z }); return; }
    this.hp = Math.max(this.floor, this.hp - dmg); this.flash = 0.12;
    w.emit('bossHit', { x: c.x, y: c.y, z: c.z, dmg, heavy: src?.heavy });
    if (this.hp <= this.floor + 0.01) {
      this.exposed = false;
      if (this.phase >= this.phases) this.defeat();
      else { this.phase++; this.set('phase'); w.combat.clear(); this.onPhase?.(); w.emit('bossPhase', { boss: this, phase: this.phase }); }
    }
  }

  defeat() {
    this.alive = false; this.hp = 0; this.set('dying');
    this.world.combat.clear(); this.onDefeat?.();
    this.world.emit('bossDefeat', { boss: this });
  }

  step(dt) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt);
    if (this.state === 'dormant' || this.state === 'intro' || this.state === 'dying') return;
    if (this.state === 'exposed') {
      this.whileExposed?.(dt);
      if ((this.exposeLeft -= dt) <= 0) { this.exposed = false; this.set('recover'); this.onRecover?.(); this.world.emit('bossRecover', { boss: this }); }
      return;
    }
    if (this.state === 'recover') { if (this.t > 1.3) this.set('idle'); this.whileRecover?.(dt); return; }
    if (this.state === 'phase') { this.whilePhase?.(dt); if (this.t > 2.4) this.set('idle'); return; }
    this.think(dt);
  }

  targets() {
    const c = this.core();
    return this.active ? [{ id: this.id, ...c, hit: (d, s) => this.hurt(d, s), boss: this }] : [];
  }
  interactables() { return []; }
}
