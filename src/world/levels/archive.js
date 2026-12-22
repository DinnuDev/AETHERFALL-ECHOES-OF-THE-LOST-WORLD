import { LevelBuilder } from '../LevelBuilder.js';

/** THE DROWNED ARCHIVE — moonlight, moving shelves and a wall that remembers an order. */
export default function build() {
  const b = new LevelBuilder({
    id: 'archive', index: 1, name: 'The Drowned Archive', subtitle: 'Level Two', theme: 'archive', seed: 53, killY: -26,
    objective: 'Climb to the reading rooms',
    intro: [
      { who: 'KAEL', text: 'Water, this high up. Falling the wrong way in places.' },
      { who: 'ILEN', text: 'The Archive drank a sea to keep its books cool. I worked here. Mind the third shelf, it bites.' },
    ],
    outro: [
      { who: 'KAEL', text: 'You said you worked here. These shelves are ten centuries old, Ilen.' },
      { who: 'ILEN', text: 'I was very good at my job.' },
      { who: 'ILEN', text: 'Go down next, into the Hollow Machine. What we wrote here, we built there.' },
    ],
  });
  const hall = (id, x, z, w, d, y, o) => b.box(id, x, z, w, d, y, { mat: 'marble', h: 2, ...o });

  // --- Quay
  const A = b.island('quay', 0, 0, 15, 0, { seed: 2.2, amp: 0.14 });
  b.lane([[0, 10], [0, 0], [0, -14]], 2.6); b.checkpoint(0, 9);
  b.arch(0, -7, { s: 1.1 }); b.wall(-8, -2, 5, 2.6, { yaw: 0.5 }); b.wall(8, 2, 4, 1.8, { yaw: -0.6 });
  b.prop('statue', -9, 6, { yaw: 1.4 }); b.prop('column', 7, -8); b.prop('brokenColumn', -6.5, -9);
  b.trail(0, 4, 0, -10, 5);
  b.echo(9.5, -3, 'Porter’s echo', 'They asked me to carry the heavy ones to the top, so the water would reach them last. I carried them. I did not ask which water.');
  [[0, -19.5, 1], [4, -26.5, 2.2], [-0.5, -33, 3.2]].forEach(([x, z, y], i) => { b.box(`step${i}`, x, z, 5, 5, y, { h: 1.6, mat: 'tile' }); b.frag(x, z, y + 1); });

  // --- Sorting stacks: the first lobbers
  hall('stacks', 0, -48, 24, 22, 3.6); b.checkpoint(0, -39);
  b.barrier('g0', 0, -37.4, 24, 3.6); b.barrier('g1', 0, -58.7, 24, 3.6, { active: true });
  b.arena({ id: 'archive-stacks', x: 0, z: -49, r: 6.5, barriers: ['g0', 'g1'], gate: ['g1'],
    waves: [[{ type: 'lobber', x: 0, z: -55 }, { type: 'skitter', x: -5, z: -52 }], [{ type: 'lobber', x: -8, z: -55 }, { type: 'sentry', x: 8, z: -55 }, { type: 'skitter', x: 0, z: -54 }]],
    open: { drop: ['g0', 'g1'] }, objective: 'Ride the drifting shelves' });
  b.on(0, -41, 4, { objective: 'Clear the sorting stacks', say: [{ who: 'ILEN', text: 'The squat ones throw ahead of your feet. Close the distance.' }] });
  for (const [x, z] of [[-10.5, -40], [10.5, -40], [-10.5, -57], [10.5, -57]]) b.prop('column', x, z, { s: 1.2 });
  b.echo(-9.5, -47, 'Cataloguer’s echo', 'Every name goes in twice. Once under who they were, once under what they held up. The second list is the longer one now.');

  // --- Drifting shelves
  b.box('shelf1', -4, -64.5, 5, 5, 3.8, { mat: 'tile', h: 0.9, motion: { type: 'sin', x: 8, period: 6.5 } });
  b.box('shelf2', 0, -73, 5, 5, 4.4, { mat: 'tile', h: 0.9, motion: { type: 'sin', y: 2.8, period: 6 } });
  b.trail(0, -62, 0, -76, 5, { y0: 4.6, y1: 7 });

  // --- Reading room: play back the order on the wall
  hall('reading', 0, -89, 24, 22, 7); b.checkpoint(0, -80.5);
  [['s0', -6.5, -88], ['s1', -2.4, -93.5], ['s2', 2.4, -93.5], ['s3', 6.5, -88]].forEach(([id, x, z], i) => b.sw(id, x, z, 'glyph', { glyph: i, label: 'Press the glyph' }));
  b.puzzle({ id: 'archive-order', type: 'sequence', inputs: ['s0', 's1', 's2', 's3'], order: ['s1', 's3', 's0', 's2'], open: { raise: ['span'], drop: ['doorR'] }, focus: { x: 8, y: 8, z: -106 }, objective: 'Cross to the lagoon', say: [{ who: 'ILEN', text: 'Filed correctly. It always did like to be read aloud.' }] });
  b.props.push({ type: 'glyphwall', x: -1, y: 7, z: -98.6, yaw: 0, s: 1, puzzle: 'archive-order' });
  b.barrier('doorR', 0, -99.8, 24, 7, { active: true });
  b.on(0, -82, 5, { objective: 'Repeat the order the wall is showing', say: [{ who: 'ILEN', text: 'Watch the wall. It shows the order, over and over, to anyone patient.' }] });
  for (const [x, z] of [[-10.5, -80.5], [10.5, -80.5], [-10.5, -97]]) b.prop('column', x, z, { s: 1.2 });
  b.echo(-9.5, -90, 'Reader’s echo', 'I came for a book about the ground. There were forty. Every one of them began: once.');
  b.box('span', 8, -106.8, 4.4, 14, 7, { mat: 'bridge', h: 0.6, active: false });

  // --- Lagoon
  const B = b.island('lagoon', 8, -127, 15, 7, { seed: 6.1, amp: 0.1 });
  b.lane([[8, -113], [8, -127], [8, -141]], 3); b.clear(8, -127, 8); b.checkpoint(8, -115.5);
  b.arena({ id: 'archive-lagoon', x: 8, z: -127, r: 8, waves: [[{ type: 'skitter', x: 2, z: -132 }, { type: 'skitter', x: 14, z: -132 }, { type: 'lobber', x: 8, z: -136 }], [{ type: 'revenant', x: 8, z: -134 }, { type: 'sentry', x: 0, z: -128 }]],
    open: { updrafts: ['up1'] }, objective: 'Ride the rising water', say: [{ who: 'ILEN', text: 'There. The old spout still remembers up from down.' }] });
  b.on(8, -119, 5, { objective: 'Clear the lagoon' });
  b.hazard({ type: 'zone', kind: 'thorns', x: 0.5, z: -120, r: 1.7 }); b.hazard({ type: 'zone', kind: 'thorns', x: 16.5, z: -135, r: 1.6 });
  b.box('hid1', 28, -127, 5, 5, 8.6, { mat: 'tile', h: 1.6 }); b.box('hid2', 34.5, -132, 5, 5, 10.8, { mat: 'tile', h: 1.8 });
  b.upgrade('lens', 34.5, -132); b.trail(22.5, -126, 28, -127, 3, { y0: 7.4, y1: 8.6, hop: 1.4 });

  // --- The spout and the bell court
  b.updraft('up1', 8, -146, 2.5, 0, 19.2, { active: false, speed: 13 });
  hall('shelf', 8, -155.5, 13, 10, 17.5); b.frag(8, -146, 12); b.frag(8, -146, 16); b.checkpoint(8, -155);
  b.on(8, -154, 5, { objective: 'Enter the bell court', say: [{ who: 'ILEN', text: 'Neris kept the hours here. It will not know you. Answer its bells and it may remember.' }] });
  b.prop('statue', 3, -157.5, { yaw: 0.4 }); b.prop('statue', 13, -157.5, { yaw: -0.4 });
  b.box('walk', 8, -164, 6, 7.4, 17.5, { mat: 'marble', h: 1.4 });
  b.cyl('court', 8, -190, 24, 17.5, { mat: 'tile', h: 6 });
  b.barrier('gateBoss', 8, -166.4, 7, 17.5); b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'neris', x: 8, z: -190, y: 17.5, yaw: 0, trigger: 20.5, objective: 'Strike each bell while it glows' };

  for (const [isl, n] of [[A, 6], [B, 6]]) { b.scatter(isl, 'tree', n, { band: [0.62, 0.86], gap: 2.6, pad: 1 }); b.scatter(isl, 'crystal', 5, { ghost: true, band: [0.55, 0.92] }); b.scatter(isl, 'fern', 28, { ghost: true, band: [0.2, 0.92] }); b.scatter(isl, 'mushroom', 16, { ghost: true, band: [0.4, 0.92] }); b.scatter(isl, 'rock', 10, { ghost: true, band: [0.5, 0.95] }); }
  b.props.push({ type: 'waterfall', x: 14.4, y: -0.2, z: 2, yaw: 1.57, s: 1, w: 5, len: 32 }, { type: 'waterfall', x: -14.4, y: -0.2, z: 0, yaw: -1.57, s: 1, w: 4, len: 32 }, { type: 'waterfall', x: -6.6, y: 6.8, z: -127, yaw: -1.57, s: 1, w: 6, len: 34 }, { type: 'waterfall', x: 12.2, y: 3.4, z: -48, yaw: 1.57, s: 1, w: 8, len: 30 }, { type: 'waterfall', x: -12.2, y: 6.8, z: -89, yaw: -1.57, s: 1, w: 7, len: 32 });
  return b;
}
