import * as THREE from 'three';
import { World } from './World.js';
import { loadLevel } from './LevelManager.js';
import { Environment } from './Environment.js';
import { THEMES } from '../render/themes.js';
import { MaterialKit, shared } from '../render/Materials.js';
import { LevelView } from '../render/LevelView.js';
import { Effects } from '../render/Effects.js';
import { EnemyView, BossView } from '../render/Actors.js';
import { PlayerAnimation } from '../player/PlayerAnimation.js';
import { loadModel } from '../render/Models.js';

const breathe = () => new Promise((r) => setTimeout(r));

/** Owns one loaded place: the simulation plus everything that draws it. Only one exists at a time. */
export class WorldManager {
  constructor(renderer) { this.renderer = renderer; this.world = null; }

  async load(id, { snapshot, upgrades, skills, bank, progress = () => {} } = {}) {
    progress(0.05);
    const level = await loadLevel(id), kinds = new Set(level.arenas.flatMap((a) => a.waves.flat().map((e) => e.type)));
    const models = Object.fromEntries(await Promise.all(['kael', level.boss.kind, ...kinds].map(async (n) => [n, await loadModel(n)])));
    progress(0.35); await breathe();
    this.unload(); const R = this.renderer, q = R.q, theme = THEMES[level.theme];
    this.models = models; this.scene = new THREE.Scene(); this.world = new World(level, { snapshot, upgrades, skills, bank });
    this.kit = new MaterialKit(theme, level.theme, q.tex); progress(0.55); await breathe();
    this.env = new Environment(this.scene, R.gl, theme, this.kit, q); progress(0.7); await breathe();
    this.view = new LevelView(this.world, this.kit, q); this.scene.add(this.view.root); progress(0.85); await breathe();
    this.fx = new Effects(this.scene, theme, q); this.kael = new PlayerAnimation(models.kael, this.kit, this.scene); this.enemies = new Map(); this.boss = null;
    R.compose(this.scene, theme); this.prev = { x: 0, y: 0, z: 0 }; this.pos = { x: 0, y: 0, z: 0 }; this.focus = new THREE.Vector3(); this.savePrev(); this.settle();
    this.world.drain().forEach((e) => this.on(e));
    await R.gl.compileAsync(this.scene, R.camera).catch(() => {}); progress(1);
    return this.world;
  }

  savePrev() { const p = this.world.player; this.prev.x = p.x; this.prev.y = p.y; this.prev.z = p.z; }
  /** After a teleport, start interpolating from the new place. */
  settle() { this.savePrev(); Object.assign(this.pos, this.prev); }

  on(e) {
    if (e.type === 'enemySpawn') this.enemies.set(e.enemy, new EnemyView(e.enemy, this.models[e.enemy.type], this.kit, this.scene));
    if (e.type === 'bossSpawn') { this.boss?.dispose(); this.boss = new BossView(e.boss, this.models[e.boss.kind], this.kit, this.scene); }
    if (e.type === 'respawn' || e.type === 'fall') this.settle();
    if (e.type === 'respawn') { for (const v of this.enemies.values()) v.dispose(); this.enemies.clear(); }
    if (e.type === 'lightning') this.env.lightning(0.55);
    this.fx.on(e, this.world); this.kael.on(e);
  }

  update(dt, alpha) {
    const w = this.world, p = w.player, a = this.prev, o = this.pos; shared.alpha = alpha; shared.uTime.value += dt;
    o.x = a.x + (p.x - a.x) * alpha; o.y = a.y + (p.y - a.y) * alpha; o.z = a.z + (p.z - a.z) * alpha; shared.uKael?.value.set(o.x, o.y, o.z); this.kit.look = o;
    this.kael.update(dt, p, o, alpha);
    for (const [e, v] of this.enemies) if (!v.update(dt)) { v.dispose(); this.enemies.delete(e); }
    this.boss?.update(dt);
    if (w.level.id === 'throne' && (this.boltT = (this.boltT ?? 4) - dt) < 0) { this.boltT = 5 + Math.random() * 9; this.env.lightning(0.35 + Math.random() * 0.4); this.onThunder?.(); }
  }
  /** Runs after the camera has moved. */
  late(dt) { const c = this.renderer.camera; this.focus.set(this.pos.x, this.pos.y, this.pos.z); this.env.update(dt, this.focus, c, this.renderer.px); this.view.update(dt, c.position, this.focus); this.fx.update(dt, this.world, this.renderer.px); }

  unload() {
    if (!this.world) return; for (const v of this.enemies.values()) v.dispose(); this.enemies.clear(); this.boss?.dispose(); this.boss = null; this.kael.dispose(); this.fx.dispose(); this.view.dispose(); this.env.dispose(); this.kit.dispose(); this.scene.clear(); this.world = null;
  }
}
