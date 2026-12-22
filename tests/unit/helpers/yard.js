import { World } from '../../../src/world/World.js';
import { LevelBuilder } from '../../../src/world/LevelBuilder.js';
import { emptyIntent } from '../../../src/player/Player.js';

export const DT = 1 / 60;
/** A bare 80 m floor with a wall, a step, a slope and a lift: just enough to measure things on. */
export function yard(extra) {
  const b = new LevelBuilder({ id: 'yard', index: 0, name: 'Yard', theme: 'garden', seed: 1, killY: -30, objective: '', intro: [], outro: [] });
  b.box('floor', 0, 0, 80, 80, 0); b.checkpoint(0, 0, 0); b.boss = { kind: 'orrum', x: 300, y: 0, z: 300, trigger: 1, objective: '' }; extra?.(b);
  return new World(b);
}
export const run = (w, sec, i = {}) => { for (let t = 0; t < sec - 1e-9; t += DT) w.step(DT, { ...emptyIntent(), ...(typeof i === 'function' ? i(t) : i) }); return w.player; };
