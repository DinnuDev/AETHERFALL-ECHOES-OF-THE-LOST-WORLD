import { LevelBuilder } from '../LevelBuilder.js';

/** THE FORGOTTEN GARDEN — learn to move, to look, and to bend light. */
export default function build() {
  const b = new LevelBuilder({
    id: 'garden', index: 0, name: 'The Forgotten Garden', subtitle: 'Level One', theme: 'garden', seed: 11, killY: -26,
    objective: 'Follow the drifting fragments',
    intro: [
      { who: 'KAEL', text: 'Landfall. The pod is finished, but the readings were right. Something down here is still running.' },
      { who: 'ILEN', text: 'You can hear me. Then the blade chose well. Walk, traveller. The garden remembers how to be crossed.' },
    ],
    outro: [
      { who: 'ILEN', text: 'One core burns again. Did you feel the ground stop shaking?' },
      { who: 'KAEL', text: 'I felt something else. For a second there were voices. Hundreds.' },
      { who: 'ILEN', text: 'Yes. Go down, into the Hollow Machine. That is where we learned to do it.' },
    ],
  });

  // --- Landing isle
  const A = b.island('landing', 0, 0, 17, 0, { seed: 1.2 });
  b.lane([[0, 12], [0, 0], [1, -16]], 2.6);
  b.checkpoint(0, 10);
  b.prop('pod', 7.5, 9.5, { yaw: 0.7 });
  b.arch(0.5, -8, { s: 1.15 });
  b.wall(-9, -4, 5, 2.4, { yaw: 0.6 }); b.wall(9, -5, 4, 1.7, { yaw: -0.4 });
  b.prop('brokenColumn', -6, -9); b.prop('column', 7, -10.5); b.prop('statue', -10.5, 4, { yaw: 1.9 });
  b.trail(0, 4, 0.5, -6, 4); b.trail(1, -15, 1.6, -22, 4, { y0: 0, y1: 1, hop: 1.4 });
  b.on(0, 10, 8, { hint: 'Move', key: 'move' });
  b.on(0.5, -11, 4, { hint: 'Jump', key: 'jump' });
  b.echo(-11.5, -1.5, 'Gardener’s echo', 'We never planted these. We only asked the stone what it wanted to grow, and it told us. It was so pleased to be asked.');

  // --- First crossing: a single jump, then a pair of steps that need two
  const B = b.island('second', 2, -29, 8.5, 1, { seed: 2.6 });
  b.lane([[1, -21], [2, -29], [5, -37]], 2.2);
  b.trail(2, -27, 4, -34, 3);
  b.on(4, -34, 4.5, { hint: 'Double jump', key: 'double' });
  b.box('step1', 7, -42.5, 5, 5, 2.6, { yaw: 0.3, h: 1.6, mat: 'tile' });
  b.box('step2', 3.5, -50.5, 5, 5, 5.4, { yaw: -0.2, h: 1.6, mat: 'tile' });
  b.trail(5.5, -38, 7, -42.5, 3, { y0: 1.4, y1: 2.6, hop: 1.4 }); b.trail(6.5, -45, 3.5, -50, 3, { y0: 3, y1: 5.4, hop: 1.8 });

  // --- Court of two crystals: strike both to raise the bridge
  const D = b.island('court', 0, -66, 13, 6, { seed: 4.1 });
  b.lane([[2, -54], [0, -66], [0, -79]], 2.6);
  b.checkpoint(1.5, -57);
  b.wall(-5, -72.5, 5, 3.2); b.wall(5.5, -73, 4, 2.2, { yaw: 0.25 });
  b.box('plinth1', -8, -63, 3.4, 3.4, 8, { h: 2.4, mat: 'ruin' }); b.box('plinth2', -8.5, -67.4, 3.2, 3.2, 10.6, { h: 5, mat: 'ruin' });
  b.sw('crysA', -8.5, -67.4, 'crystal', { label: 'Strike the crystal' });
  b.sw('crysB', 9, -66, 'crystal', { label: 'Strike the crystal' });
  b.hazard({ type: 'zone', kind: 'thorns', x: 6.3, z: -63.2, r: 1.5 }); b.hazard({ type: 'zone', kind: 'thorns', x: 6.2, z: -68.2, r: 1.5 });
  b.prop('column', 4.5, -59); b.prop('column', -4.5, -60); b.prop('brokenColumn', 3, -75);
  b.frag(-8, -63); b.frag(-8.5, -67.4, 13); b.trail(5, -65.8, 8, -66, 2);
  b.box('bridge1', 0, -84.5, 4.4, 15, 6, { mat: 'bridge', h: 0.6, active: false });
  b.puzzle({ id: 'garden-bridge', type: 'all', inputs: ['crysA', 'crysB'], open: { raise: ['bridge1'] }, focus: { x: 0, y: 7, z: -84 }, objective: 'Cross the woken bridge', say: [{ who: 'ILEN', text: 'It knows the shape of a hand that means well. Cross.' }] });
  b.on(1, -59, 7, { objective: 'Wake the two crystals', say: [{ who: 'ILEN', text: 'Two crystals hold the bridge asleep. Strike them.' }], hint: 'Blade', key: 'attack' });

  // --- Skitter hollow: the first fight
  const E = b.island('hollow', 0, -107, 16, 6, { seed: 5.3 });
  b.lane([[0, -92], [0, -107], [11, -118]], 3); b.clear(0, -107, 7);
  b.arch(0, -95.5, { s: 1 });
  b.barrier('gateE0', 0, -92.6, 9, 6); b.barrier('gateE1', 11.8, -117, 12, 6, { yaw: 0.75, active: true });
  b.arena({ id: 'garden-hollow', x: 0, z: -107, r: 10, barriers: ['gateE0', 'gateE1'], gate: ['gateE1'],
    waves: [[{ type: 'skitter', x: -5, z: -112 }, { type: 'skitter', x: 5, z: -113 }], [{ type: 'skitter', x: 0, z: -117 }, { type: 'skitter', x: -8, z: -106 }, { type: 'skitter', x: 8, z: -106 }]],
    open: { drop: ['gateE0', 'gateE1'] }, objective: 'Reach the falls', say: [{ who: 'KAEL', text: 'They came up out of the roots. Were they waiting for me?' }, { who: 'ILEN', text: 'For anyone. They tend the garden. You are not on the list of things that grow.' }] });
  b.on(0, -100, 5, { objective: 'Clear the hollow', hint: 'Dodge', key: 'dodge' });
  b.prop('statue', -11, -112, { yaw: 1.2 }); b.wall(9, -101, 4, 2.4, { yaw: 0.8 });
  b.echo(-9.5, -99.5, 'Child’s echo', 'Grandmother went into the light today. She said it does not hurt. She said she would be the warm part of the wind. I have been standing in the wind all day.');

  // --- Dash the falls
  b.box('ledge0', 14.2, -123.2, 5, 5, 6.2, { yaw: 0.75, h: 2, mat: 'tile' });
  b.checkpoint(14.2, -123.2, 2.35);
  const F = b.island('falls', 27, -138, 9, 6, { seed: 6.8 });
  b.trail(16.5, -126, 21, -132, 4, { y0: 6.2, y1: 6.2, hop: 1.6 });
  b.on(13, -121, 5, { hint: 'Dash', key: 'dash', objective: 'Dash across the gap' });
  b.lane([[21, -132], [27, -138], [24, -147]], 2.2);
  b.hazard({ type: 'zone', kind: 'thorns', x: 30.5, z: -142, r: 1.8 });
  b.box('secret1', 38.5, -146, 4, 4, 9, { h: 1.6, mat: 'tile' }); b.box('secret2', 45, -152, 5, 5, 11.6, { h: 2, mat: 'tile' });
  b.upgrade('vital', 45, -152); b.trail(33, -141, 38.5, -146, 3, { y0: 6.5, y1: 9, hop: 1.5 });
  b.box('hop1', 23, -152, 4.4, 4.4, 7, { h: 1.6, mat: 'tile', motion: { type: 'sin', y: 1.2, period: 5 } });
  b.trail(23.5, -149, 23, -156, 3, { y0: 8, y1: 8.6, hop: 1 });

  // --- Prism court: rehearse the trick that breaks the Warden
  const G = b.island('prisms', 18, -172, 15, 8, { seed: 8.2, amp: 0.1 });
  b.lane([[22, -158], [18, -172], [10, -184]], 2.6); b.clear(18, -172, 9);
  b.checkpoint(21, -160.5);
  b.beam({ id: 'garden-prism', emitter: { x: 28, z: -166, dir: 6 }, prisms: [{ x: 18, z: -166, dir: 2 }, { x: 18, z: -178, dir: 5 }], receptor: { x: 8, z: -178 }, answer: [4, 6],
    open: { raise: ['bridge2'], drop: ['gateG'] }, focus: { x: 4.4, y: 9, z: -192 }, objective: 'Climb to the Warden’s ring', say: [{ who: 'ILEN', text: 'Light goes where it is shown. Remember that. The Warden does not.' }] });
  b.on(20, -163, 6, { objective: 'Carry the light to the gate', say: [{ who: 'ILEN', text: 'Turn the prisms. Lead the light from one to the next.' }], hint: 'Interact', key: 'interact' });
  b.arch(10.7, -182.7, { s: 1, yaw: 0.597 }); b.barrier('gateG', 10.7, -182.7, 7, 8, { yaw: 0.597, active: true });
  b.wall(28, -176, 5, 3, { yaw: 1.2 }); b.prop('column', 25.5, -161.5); b.prop('brokenColumn', 13, -161.5); b.prop('column', 11, -169);
  b.trail(15, -174, 11.5, -181, 4);
  b.box('bridge2', 4.4, -192, 4.6, 21, 8, { mat: 'bridge', h: 0.6, yaw: 0.597, active: false });
  b.echo(27, -170.5, 'Lightwright’s echo', 'A core is only a lens. I have said this in council until my throat closed. A lens makes nothing. So I ask you again: what are we shining through it?');

  // --- The Warden's ring
  const H = b.island('ring', -16, -222, 28, 8, { seed: 9.9, amp: 0.05, h: 26 });
  b.cyl('dais', -16, -222, 20.5, 8.18, { mat: 'tile', h: 0.8 });
  b.checkpoint(-2.5, -202, -2.54);
  b.clear(-16, -222, 21.5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.13; const x = -16 + Math.sin(a) * 23.4, z = -222 + Math.cos(a) * 23.4; if (Math.hypot(x + 2, z + 201) > 7) b.prop(i % 3 ? 'column' : 'brokenColumn', x, z, { s: 1.2 }); }
  b.barrier('gateBoss', -1, -199.8, 9, 8, { yaw: 0.597 });
  b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'orrum', x: -16, z: -222, y: 8.18, yaw: 0.4, trigger: 19, objective: 'Wake the pillars. Turn its light against it.' };

  // --- Growth
  for (const [isl, trees, rocks] of [[A, 7, 5], [B, 3, 3], [D, 5, 4], [E, 8, 5], [F, 4, 3], [G, 6, 5], [H, 4, 5]]) {
    b.scatter(isl, 'tree', trees, { band: [0.6, 0.86], gap: 2.6, pad: 1 });
    b.scatter(isl, 'crystal', rocks, { ghost: true, band: [0.55, 0.92] });
    b.scatter(isl, 'fern', trees * 5, { ghost: true, band: [0.2, 0.92] });
    b.scatter(isl, 'mushroom', trees * 2, { ghost: true, band: [0.4, 0.92] });
    b.scatter(isl, 'rock', rocks * 2, { ghost: true, band: [0.5, 0.95] });
  }
  b.props.push(
    { type: 'waterfall', x: 32.5, y: 5.8, z: -131.2, yaw: 2.35, s: 1, w: 5, len: 34 }, { type: 'waterfall', x: -15.2, y: 5.8, z: -108, yaw: -1.57, s: 1, w: 6, len: 34 },
    { type: 'waterfall', x: 15.8, y: 0, z: 3, yaw: 1.57, s: 1, w: 4.5, len: 30 }, { type: 'waterfall', x: -12, y: 5.9, z: -61, yaw: -1.2, s: 1, w: 3.4, len: 30 },
  );
  return b;
}
