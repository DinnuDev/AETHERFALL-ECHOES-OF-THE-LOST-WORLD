import { LevelBuilder } from '../LevelBuilder.js';

/** THE SHATTERED THRONE — everything learned, in a storm. */
export default function build() {
  const b = new LevelBuilder({
    id: 'throne', index: 2, name: 'The Shattered Throne', subtitle: 'Level Three', theme: 'throne', seed: 37, killY: -26,
    objective: 'Cross the breaking causeway',
    intro: [
      { who: 'KAEL', text: 'It is coming apart faster up here.' },
      { who: 'ILEN', text: 'He is letting it. Every core you light calls to the last one, and he will not let it answer.' },
    ],
    outro: [
      { who: 'VAEL', text: 'They are awake in there. All of them. I could not light it, knowing that. I could not let it go dark, either. So I sat down.' },
      { who: 'KAEL', text: 'You could have asked them.' },
      { who: 'ILEN', text: 'He is asking now. Listen.' },
      { who: 'KAEL', text: 'They are not holding up the land any more. They are letting it down. Gently.' },
      { who: 'ILEN', text: 'Ground. Real ground. Kael, there is a light on it. Someone down there has a lamp in the window.' },
    ],
  });
  const slab = (id, x, z, w, d, y, o) => b.box(id, x, z, w, d, y, { mat: 'marble', h: 2, ...o });

  // --- Broken causeway
  slab('stair', 0, 0, 18, 16, 0);
  b.checkpoint(0, 4.5);
  b.prop('statue', -7, -5, { yaw: 0.4, s: 1.2 }); b.prop('statue', 7, -5, { yaw: -0.4, s: 1.2 }); b.prop('obelisk', -7.5, 5); b.prop('obelisk', 7.5, 5);
  b.on(0, -3, 6, { hint: 'The pale slabs will not hold you for long. Keep moving.' });
  [[0, -12.5, 0.2], [3.5, -19, 1.2], [-1.5, -25.5, 2.2], [2.5, -32, 3.2]].forEach(([x, z, y], i) => { b.box(`crumb${i}`, x, z, 4.4, 4.4, y, { mat: 'crumble', h: 0.7, crumble: 0.85 }); b.frag(x, z, y + 1); });

  // --- Honour court: revenants
  slab('court', 0, -47, 24, 22, 3.4);
  b.checkpoint(0, -38.8);
  b.barrier('g0', 0, -36.4, 10, 3.4); b.barrier('g1', 0, -57.6, 24, 3.4, { active: true });
  b.arena({ id: 'throne-court', x: 0, z: -47, r: 7, barriers: ['g0', 'g1'], gate: ['g1'],
    waves: [[{ type: 'revenant', x: 0, z: -53 }], [{ type: 'revenant', x: -6, z: -52 }, { type: 'revenant', x: 6, z: -52 }], [{ type: 'sentry', x: -8, z: -54 }, { type: 'sentry', x: 8, z: -54 }, { type: 'revenant', x: 0, z: -54 }]],
    open: { drop: ['g0', 'g1'], updrafts: ['up1'] }, objective: 'Ride the storm’s breath', say: [{ who: 'ILEN', text: 'The wind is rising through the broken floor. Step into it.' }] });
  b.on(0, -41, 4, { objective: 'Survive the honour court', say: [{ who: 'ILEN', text: 'His guard. When one fades, do not stand still.' }] });
  for (const [x, z] of [[-10.5, -38], [10.5, -38], [-10.5, -56], [10.5, -56]]) b.prop('column', x, z, { s: 1.2 });
  b.echo(-9.8, -47, 'Guard’s echo', 'The Regent has not moved in nine days. I bring water. He asks me my name each time and each time he writes it down. I think he is afraid of forgetting even one of us.');

  // --- Updraft shaft
  b.updraft('up1', 0, -63, 2.4, -6, 15.5, { active: false, speed: 13 });
  slab('shelf', 0, -72, 12, 9, 14);
  b.trail(0, -63, 0, -63, 1, { y0: 8 }); b.frag(0, -63, 13);
  b.checkpoint(0, -72);
  b.on(0, -70, 5, { objective: 'Outrun the lightning', hint: 'Keep off the bright circles. The strike comes a breath later.' });

  // --- Lightning causeway
  slab('cause1', 0, -88, 8, 18, 14); slab('cause2', 3, -108, 8, 15, 15);
  b.hazard({ type: 'strikes', x: 1, z: -97, hx: 10, hz: 21, y: 14, period: 1.25 });
  b.arena({ id: 'throne-cause', x: 3, z: -109, r: 5, waves: [[{ type: 'sentry', x: 0.5, z: -113 }, { type: 'skitter', x: 5, z: -112 }]] });
  b.trail(0, -81, 0, -95, 4); b.trail(3, -103, 3, -113, 3);
  b.prop('obelisk', -3, -81, { s: 0.8 }); b.prop('obelisk', 3, -94, { s: 0.8 });

  // --- Bell court: three bells inside one breath
  slab('bells', 0, -132, 28, 24, 16);
  slab('belllink', 2.5, -117.8, 6, 5, 15.6);
  b.checkpoint(2.5, -122.5);
  b.box('ped1', -9.5, -128, 4.4, 4.4, 18.4, { mat: 'ruin', h: 3 }); b.box('ped2', 9.5, -128, 4.4, 4.4, 18.4, { mat: 'ruin', h: 3 }); b.box('ped3', 0, -139.5, 4.4, 4.4, 18.8, { mat: 'ruin', h: 3.4 });
  b.sw('b1', -9.5, -128, 'crystal', { label: 'Ring the bell' }); b.sw('b2', 9.5, -128, 'crystal', { label: 'Ring the bell' }); b.sw('b3', 0, -139.5, 'crystal', { label: 'Ring the bell' });
  b.puzzle({ id: 'throne-bells', type: 'timed', window: 11, inputs: ['b1', 'b2', 'b3'], open: { drop: ['doorBells'], updrafts: ['up2'] }, focus: { x: 0, y: 18, z: -147 }, objective: 'Climb the shattered tower' });
  b.barrier('doorBells', 0, -143.6, 28, 16, { active: true });
  b.on(2, -124, 6, { objective: 'Ring all three bells before the first fades', say: [{ who: 'ILEN', text: 'Three bells, one breath. Your blade or your bolts, it does not matter which.' }] });
  b.hazard({ type: 'laser', x: 0, z: -131, y: 16.55, len: 7, arms: 2, speed: 0.9 });
  b.prop('column', -12.5, -122); b.prop('column', 12.5, -122); b.prop('column', -12.5, -142); b.prop('column', 12.5, -142);
  b.echo(-11.5, -135, 'Bellringer’s echo', 'We rang for each one who went in. Then for each hundred. Then the Regent asked us to stop, because the ringing never did.');

  // --- Shattered tower
  b.box('t1', 0, -149, 4.4, 4.4, 16.6, { mat: 'crumble', h: 0.7, crumble: 0.85 });
  b.box('t2', -5, -155, 5, 5, 17.6, { mat: 'marble', h: 0.9, motion: { type: 'sin', x: 10, period: 5.5 } });
  b.box('t3', 0, -163, 4.6, 4.6, 19, { mat: 'crumble', h: 0.7, crumble: 0.85 });
  b.updraft('up2', 0, -169.5, 2.4, 6, 29.5, { active: false, speed: 13 });
  b.frag(0, -149, 17.8); b.frag(0, -155, 18.8); b.frag(0, -163, 20.2); b.frag(0, -169.5, 25); b.frag(0, -169.5, 28);
  b.box('nook', 13.5, -168, 5, 5, 25, { mat: 'marble', h: 1.4 }); b.upgrade('resonance', 13.5, -168);

  // --- Last guard
  slab('guard', 0, -187, 26, 26, 28);
  b.checkpoint(0, -177);
  b.barrier('l1', 0, -199.6, 26, 28, { active: true });
  b.arena({ id: 'throne-guard', x: 0, z: -187, r: 7.5, barriers: ['l1'], gate: ['l1'],
    waves: [[{ type: 'bulwark', x: 0, z: -195 }, { type: 'revenant', x: -7, z: -190 }], [{ type: 'bulwark', x: 6, z: -195 }, { type: 'sentry', x: -8, z: -196 }, { type: 'revenant', x: 0, z: -196 }, { type: 'skitter', x: 8, z: -183 }]],
    open: { drop: ['l1'] }, objective: 'Face the Regent', say: [{ who: 'VAEL', text: 'You carry them in your pockets like coins. Do you know what you have been picking up?' }, { who: 'KAEL', text: 'The fragments.' }, { who: 'VAEL', text: 'People.' }] });
  b.on(0, -180, 5, { objective: 'Defeat the last guard' });
  for (const [x, z] of [[-11, -176], [11, -176], [-11, -198], [11, -198]]) b.prop('column', x, z, { s: 1.3 });
  b.echo(10.5, -187, 'Ilen’s echo', 'My name is Ilen Oru, archivist. I am willing. I would like, if it is possible, to be the part that remembers.');

  // --- Throne
  b.box('stairs', 0, -205.5, 10, 11.4, 32, { mat: 'marble', ramp: -4, h: 6 });
  b.cyl('throne', 0, -236, 25, 32, { mat: 'throne', h: 7 });
  b.checkpoint(0, -212.6);
  b.barrier('gateBoss', 0, -211.6, 11, 32);
  b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'vael', x: 0, z: -236, y: 32, yaw: 0, trigger: 21, objective: 'Return his echoes with your blade' };
  return b;
}
