import { describe, it, expect } from 'vitest';
import { World } from '../../src/world/World.js';
import { Bot } from './helpers/bot.js';
import { emptyIntent } from '../../src/player/Player.js';
import garden from '../../src/world/levels/level1.js';
import machine from '../../src/world/levels/level2.js';
import throne from '../../src/world/levels/level3.js';
import archive from '../../src/world/levels/archive.js';
import frost from '../../src/world/levels/frost.js';
import ember from '../../src/world/levels/ember.js';

/** Waves are jumped, everything else is walked away from. */
const jumpWave = (w) => w.combat.waves.some((v) => { const d = Math.hypot(w.player.x - v.x, w.player.z - v.z) - v.r; return d > 0 && d < 2.6; });
const report = (name, bot) => console.log(`${name}: ${Math.round(bot.w.time)}s simulated, ${bot.hits} hits taken, ${bot.falls} falls, ${bot.w.fragmentCount} fragments`);

export function beatOrrum(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 400, () => {
    const p = bot.p;
    if (b.exposed) { bot.punish(); return {}; }
    const off = b.pillars.filter((q) => !q.on);
    const jump = jumpWave(w);
    if (off.length) {
      const q = off.sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0];
      // Walk round the Warden rather than through it.
      const a = Math.atan2(p.x - b.x, p.z - b.z), ta = Math.atan2(q.x - b.x, q.z - b.z);
      let da = ta - a; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
      const na = Math.abs(da) > 0.35 ? a + Math.sign(da) * 0.35 : ta, R = Math.abs(da) > 0.35 ? 13 : 14.2;
      const near = Math.hypot(q.x - p.x, q.z - p.z) < 3;
      return { ...bot.steer(b.x + Math.sin(na) * R, b.z + Math.cos(na) * R), jump, interact: near && Math.floor(w.time * 60) % 10 === 0 };
    }
    // All lit: stand behind a pillar.
    const q = b.pillars[0], a = Math.atan2(q.x - b.x, q.z - b.z), tx = b.x + Math.sin(a) * 19.5, tz = b.z + Math.cos(a) * 19.5;
    if (Math.hypot(tx - p.x, tz - p.z) < 0.6) return { jump };
    const pa = Math.atan2(p.x - b.x, p.z - b.z); let da = a - pa; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832;
    const na = Math.abs(da) > 0.3 ? pa + Math.sign(da) * 0.3 : a;
    return { ...bot.steer(b.x + Math.sin(na) * 19.5, b.z + Math.cos(na) * 19.5), jump };
  });
}

export function beatKarrion(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 500, () => {
    const p = bot.p;
    if (b.exposed) { bot.punish(); return {}; }
    const jump = jumpWave(w);
    const live = b.vents.find((v) => v.on > 0);
    if (!live) {
      const v = b.vents.filter((q) => !q.spent).sort((m, n) => Math.hypot(m.vx - p.x, m.vz - p.z) - Math.hypot(n.vx - p.x, n.vz - p.z))[0];
      if (!v) return { jump };
      const near = Math.hypot(v.vx - p.x, v.vz - p.z) < 2.6;
      return { ...bot.steer(v.vx, v.vz), jump, interact: near && Math.floor(w.time * 60) % 10 === 0 };
    }
    // Keep the live vent between Kael and the engine.
    const a = Math.atan2(live.x - b.x, live.z - b.z), tx = live.x + Math.sin(a) * 5, tz = live.z + Math.cos(a) * 5;
    if (Math.hypot(tx - p.x, tz - p.z) < 0.8) return { jump };
    return { ...bot.steer(tx, tz), jump, sprint: true };
  });
}

export function beatVael(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 600, () => {
    const p = bot.p, f = Math.floor(w.time * 60);
    if (b.exposed) { bot.punish(); return {}; }
    const jump = jumpWave(w);
    if (b.phase === 2 && b.anchors.some((q) => q.on)) {
      const q = b.anchors.find((m) => m.on);
      if (p.y > q.y - 1.6) return { ...bot.steer(q.x, q.z), jump: false, attack: Math.hypot(q.x - p.x, q.z - p.z) < 2.6 && f % 6 === 0 };
      return { ...bot.steer(q.up.x, q.up.z), jump: false };
    }
    if (b.state === 'lunge' || (b.state === 'windLunge' && b.t > 0.72)) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      return { attack: d < 8 && (p.state !== 'attack') };
    }
    const orb = w.combat.shots.find((s) => s.live && s.team === 'enemy' && s.kind === 'echo' && s.wait <= 0);
    if (orb) {
      const dx = orb.x - p.x, dz = orb.z - p.z, d = Math.hypot(dx, dz) || 1;
      return { mx: (dx / d) * 0.3, mz: (dz / d) * 0.3, attack: d < 4.2 && p.state !== 'attack', jump };
    }
    const danger = w.combat.telegraphs.find((g) => g.shape === 'circle' && Math.hypot(g.x - p.x, g.z - p.z) < g.r + 0.8);
    if (danger) { const dx = p.x - danger.x + 0.01, dz = p.z - danger.z, d = Math.hypot(dx, dz); return { mx: dx / d, mz: dz / d }; }
    return { ...(Math.hypot(p.x - b.cx, p.z - b.cz) > 14 ? bot.steer(b.cx, b.cz) : {}), jump };
  });
}

export function beatNeris(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 500, () => {
    const p = bot.p; if (b.exposed) { bot.punish(); return {}; } const jump = jumpWave(w); if (!b.lit) return { jump };
    const dx = b.lit.x - p.x, dz = b.lit.z - p.z, d = Math.hypot(dx, dz) || 1; return { mx: d > 2 ? dx / d : 0, mz: d > 2 ? dz / d : 0, sprint: d > 6, jump, attack: d < 2.6 && Math.floor(w.time * 60) % 8 === 0 };
  });
}
export function beatIskarn(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 500, () => {
    const p = bot.p; if (b.exposed) { bot.punish(); return {}; } const jump = jumpWave(w), h = b.hearts.filter((q) => q.hp > 0).sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0]; if (!h || b.state === 'phase') return { jump };
    const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz) || 1; return { mx: d > 1.6 ? dx / d : dx * 0.1, mz: d > 1.6 ? dz / d : dz * 0.1, sprint: d > 6, jump, attack: d < 2.8 && Math.floor(w.time * 60) % 8 === 0 };
  });
}
export function beatTharn(bot) {
  const { w } = bot, b = w.boss;
  bot.until(() => !b.alive, 600, () => {
    const p = bot.p; if (b.exposed) { bot.punish(); return {}; } const jump = jumpWave(w), g = w.combat.telegraphs.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 1.4);
    if (g) { let dx = p.x - g.x + 0.01, dz = p.z - g.z; if (Math.hypot(p.x - b.cx, p.z - b.cz) > 9) { dx = p.z - b.cz; dz = b.cx - p.x; } const d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d, sprint: true, dash: g.t < 0.05, jump }; }
    return { ...(Math.hypot(p.x - b.cx, p.z - b.cz) > 12 ? bot.steer(b.cx, b.cz) : {}), jump };
  });
}

describe('every level can be finished with ordinary inputs', () => {
  it('The Forgotten Garden', () => {
    const w = new World(garden()), bot = new Bot(w);
    bot.path([0.5, -8], [1, -15], [2, -29], [4.5, -36], [7, -42.5, 2.6], [3.5, -50.5, 5.4], [1.5, -57]);
    bot.path([-4, -63], [-8, -63, 8], [-8.5, -67.4, 10.6]); bot.tick(); bot.tick({ interact: true }); bot.wait(0.5);
    bot.path([-4, -65.5], [0, -65.7], [5, -65.7]).use(8, -65.8); bot.has('garden-bridge');
    bot.path([0, -76], [0, -90]).arena('garden-hollow', 0, -107);
    bot.path([8, -114], [14.2, -123.2], [21.8, -132.6, 6], [27, -138], [24, -145.5], [23, -152], [21, -160.5]);
    bot.path([20, -164]).use(18, -164.2); bot.use(18, -164.2); // prism one, two eighths
    bot.path([14, -171]).use(17.2, -177); bot.has('garden-prism');
    bot.path([12, -181], [4.4, -192], [-2.5, -202]).enterBoss();
    beatOrrum(bot); bot.finish(); report('garden', bot);
    expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(6);
  });

  it('The Hollow Machine', () => {
    const w = new World(machine()), bot = new Bot(w);
    bot.path([0, -7], [0, -11.5]);
    for (const [i, z] of [[0, -19], [1, -27], [2, -35]]) { const h = w.level.hazards.filter((q) => q.type === 'crusher')[i]; bot.until(() => { const k = (w.time / h.period + h.phase) % 1; return k > 0.0 && k < 0.2; }); bot.go(0, z, { sprint: true }); }
    bot.path([0, -41]).arena('machine-hall', 0, -49);
    bot.path([0, -58]).board('lift1', 8).board('lift2', 9).board('lift3', 9);
    bot.until(() => w.solid.lift3.y > 5); bot.path([0, -95.5]);
    bot.use(-7, -105.2); bot.use(7, -105.2); // outer relays also flip the middle: twice leaves it dark
    bot.use(0, -109.6); bot.has('machine-relay');
    bot.path([0, -113.5]).board('gearA', 12); bot.board('gearB', 17); bot.board('gearC', 17);
    bot.go(0, -157.5, { y: 9 }).arena('machine-bulwark', 0, -166);
    bot.path([0, -176], [0, -183]);
    for (const [x, z] of [[2.2, -192.2], [-6, -188], [6, -188], [-2.2, -192.2]]) bot.use(x, z);
    bot.has('machine-glyphs');
    bot.go(7.4, -198).go(7.4, -203); bot.until(() => w.solid.lift.lift > 7.9, 12); bot.path([7.4, -209]).enterBoss();
    beatKarrion(bot); bot.finish(); report('machine', bot);
    expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(6);
  });

  it('The Shattered Throne', () => {
    const w = new World(throne()), bot = new Bot(w);
    bot.path([0, -6], [0, -12.5], [3.5, -19], [-1.5, -25.5], [2.5, -32], [0, -38.8]).arena('throne-court', 0, -47);
    bot.path([0, -56.5]);
    bot.until(() => bot.p.y > 14.6, 15, () => bot.steer(0, -63)); bot.go(0, -71, { y: 14 });
    bot.path([0, -81], [0, -95], [2, -103]).arena('throne-cause', 3, -109); bot.path([2.5, -114], [2.5, -122.5]);
    // Bells: bolts reach the crystals from the floor.
    const shoot = (x, z) => bot.until(() => w.switches.find((s) => Math.hypot(s.x - x, s.z - z) < 1).on, 8, () => { const p = bot.p, dx = x - p.x, dy = 19.6 - p.y - 1.35, dz = z - p.z, l = Math.hypot(dx, dy, dz); return { aiming: true, aim: { x: dx / l, y: dy / l, z: dz / l }, fire: true }; });
    shoot(-9.5, -128); shoot(9.5, -128); shoot(0, -139.5); bot.has('throne-bells');
    bot.path([9.5, -135], [4, -142.8], [0, -149, 16.6]).board('t2', 6.5);
    bot.until(() => Math.abs(w.solid.t2.x) < 2, 10); bot.go(0, -163, { y: 19 });
    bot.until(() => bot.p.y > 28.6, 15, () => bot.steer(0, -169.5)); bot.go(0, -177, { y: 28 }).arena('throne-guard', 0, -187);
    bot.path([0, -199], [0, -206], [0, -212.6]).enterBoss();
    beatVael(bot); bot.finish(); report('throne', bot);
    expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(8);
  });
});

describe('the three places between can be finished too', () => {
  it('The Drowned Archive', () => {
    const w = new World(archive()), bot = new Bot(w);
    bot.path([0, -7], [0, -13], [0, -19.5, 1], [4, -26.5, 2.2], [-0.5, -33, 3.2], [0, -39]).arena('archive-stacks', 0, -48);
    bot.path([0, -58]).board('shelf1', 8).board('shelf2', 9); bot.until(() => w.solid.shelf2.y > 6.4); bot.path([0, -80.5]);
    for (const [x, z] of [[-2.4, -92.7], [6.5, -87.2], [-6.5, -87.2], [2.4, -92.7]]) bot.use(x, z); bot.has('archive-order');
    bot.path([8, -97.5], [8, -106], [8, -115.5]).arena('archive-lagoon', 8, -127);
    bot.path([8, -140]); bot.until(() => bot.p.y > 18, 15, () => bot.steer(8, -146)); bot.go(8, -154, { y: 17.5 }).path([8, -164]).enterBoss();
    beatNeris(bot); bot.finish(); report('archive', bot); expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(6);
  });
  it('The Frozen Choir', () => {
    const w = new World(frost()), bot = new Bot(w);
    bot.path([0, -8], [0, -14], [0, -20], [3.5, -26.5], [-1.5, -33], [1.5, -39.5], [0, -45]).arena('frost-stalls', 0, -56);
    bot.path([0, -70], [0, -78], [0, -87.5]);
    const shoot = (x, z) => bot.until(() => w.switches.find((s) => Math.hypot(s.x - x, s.z - z) < 1).on, 8, () => { const p = bot.p, s = w.switches.find((q) => Math.hypot(q.x - x, q.z - z) < 1), dx = x - p.x, dy = s.y + 1.2 - p.y - 1.35, dz = z - p.z, l = Math.hypot(dx, dy, dz); return { aiming: true, aim: { x: dx / l, y: dy / l, z: dz / l }, fire: true }; });
    shoot(-9.5, -95); shoot(9.5, -95); shoot(0, -106); bot.has('frost-bells');
    bot.path([6, -100], [5, -108.5], [0, -114.5, 4.2]).board('climb2', 7); bot.until(() => Math.abs(w.solid.climb2.x) < 2, 10); bot.path([0, -129, 6.8], [4.5, -135, 8.2], [2, -140.5]).arena('frost-shrine', 0, -151);
    bot.path([0, -162.5], [0, -174]).enterBoss();
    beatIskarn(bot); bot.finish(); report('frost', bot); expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(6);
  });
  it('The Ember Wastes', () => {
    const w = new World(ember()), bot = new Bot(w);
    bot.path([0.5, -8], [1, -14], [1, -20.5], [3, -33], [1, -41], [0, -46.5]).use(-6.5, -54.2).use(4, -63.2); bot.has('ember-dial');
    bot.path([0, -71], [0, -80], [0, -88.5], [0, -106], [0, -111.5]).arena('ember-caravan', 0, -123);
    bot.path([0, -138.5]); bot.until(() => bot.p.y > 13.8, 15, () => bot.steer(0, -145)); bot.go(0, -153, { y: 13 }).path([0, -157.5], [0, -162.5], [0, -170], [0, -185], [0, -190]).enterBoss();
    beatTharn(bot); bot.finish(); report('ember', bot); expect(w.complete).toBe(true); expect(bot.falls).toBeLessThan(6);
  });
});

describe('the optional upgrades are reachable', () => {
  it.each([
    ['vital', garden, { x: 27, y: 6, z: -138 }, (b) => b.path([32, -141.5], [38.5, -146, 9], [45, -152, 11.6])],
    ['capacitor', machine, { x: 10.5, y: 7.4, z: -134 }, (b) => b.path([21.5, -137, 8.6], [28, -143, 10.8])],
    ['lens', archive, { x: 21, y: 7, z: -126 }, (b) => b.path([28, -127, 8.6], [34.5, -132, 10.8])],
    ['hearth', frost, { x: 11, y: 9.2, z: -152 }, (b) => b.path([20.5, -152, 11])],
    ['stride', ember, { x: 6, y: 13.2, z: -177 }, (b) => b.path([15.5, -177, 15])],
    ['resonance', throne, { x: 0, y: 28, z: -177 }, (b) => b.path([5, -174.5], [13.5, -168, 25])],
  ])('%s', (kind, build, from, route) => {
    const w = new World(build()), bot = new Bot(w);
    Object.assign(w.player, from, { safe: { ...from } });
    route(bot); bot.wait(0.3);
    expect(w.upgrades[kind]).toBe(true);
    expect(emptyIntent().jump).toBe(false);
  });
});
