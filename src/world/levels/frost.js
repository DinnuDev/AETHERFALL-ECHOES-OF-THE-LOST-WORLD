import { LevelBuilder } from '../LevelBuilder.js';

/** THE FROZEN CHOIR — thin ice, slow bells and a long white climb. */
export default function build() {
  const b = new LevelBuilder({
    id: 'frost', index: 3, name: 'The Frozen Choir', subtitle: 'Level Four', theme: 'frost', seed: 71, killY: -26,
    objective: 'Follow the singing',
    intro: [
      { who: 'KAEL', text: 'I can hear singing. Tell me you can hear it too.' },
      { who: 'ILEN', text: 'They sang to keep the cold in. The core beneath them must never be warm. Step lightly. The ice is older than you.' },
    ],
    outro: [
      { who: 'KAEL', text: 'It stopped. The singing stopped.' },
      { who: 'ILEN', text: 'They were waiting for someone to tell them they could rest.' },
      { who: 'ILEN', text: 'There is one more country between us and the throne. It was a garden too, once. Bring water.' },
    ],
  });
  const ice = (id, x, z, y) => { b.box(id, x, z, 4.6, 4.6, y, { mat: 'crumble', h: 0.7, crumble: 1 }); b.frag(x, z, y + 1); };

  // --- Snowfield and thin ice
  const A = b.island('drift', 0, 0, 16, 0, { seed: 3.4, amp: 0.12 });
  b.lane([[0, 11], [0, 0], [0, -15]], 2.6); b.checkpoint(0, 10); b.arch(0, -8.5, { s: 1.2 });
  b.prop('obelisk', -7, -8); b.prop('obelisk', 7, -8); b.prop('statue', 10, 4, { yaw: -1.6 }); b.wall(-9.5, 2, 5, 2.2, { yaw: 0.9 });
  b.trail(0, 5, 0, -6, 4); b.on(0, -12, 5, { hint: 'The pale ice breaks. Do not stop on it.', objective: 'Cross the thin ice' });
  b.echo(-9, 6.5, 'Chorister’s echo', 'Forty-one voices and one breath between us. When one stops, the next begins. In nine years nobody has heard us inhale.');
  ice('ice0', 0, -20, 0.6); ice('ice1', 3.5, -26.5, 1.4); ice('ice2', -1.5, -33, 2.2); ice('ice3', 1.5, -39.5, 2.8);

  // --- Choir stalls
  const B = b.island('stalls', 0, -57, 15, 3.2, { seed: 5.2, amp: 0.08 });
  b.lane([[0, -43], [0, -57], [0, -71]], 3); b.clear(0, -57, 8); b.checkpoint(0, -45);
  b.arena({ id: 'frost-stalls', x: 0, z: -57, r: 8, waves: [[{ type: 'revenant', x: 0, z: -65 }, { type: 'sentry', x: -8, z: -60 }], [{ type: 'sentry', x: 8, z: -62 }, { type: 'lobber', x: -7, z: -64 }, { type: 'skitter', x: 4, z: -64 }, { type: 'skitter', x: -3, z: -65 }]],
    open: { raise: ['arc1'] }, objective: 'Cross the frozen arc' });
  b.on(0, -48, 5, { objective: 'Quiet the stalls' });
  b.box('arc1', 0, -78.5, 4.4, 15, 3.2, { mat: 'bridge', h: 0.6, active: false });
  b.echo(9.5, -54, 'Conductor’s echo', 'I lowered my hand to end the piece. No one could see it. It was already too dark, and I think I was already singing.');

  // --- Bell floor: three bells inside one breath
  b.box('floor', 0, -98, 28, 24, 3.2, { mat: 'marble', h: 2 }); b.checkpoint(0, -87.5);
  b.box('ped1', -9.5, -95, 4.4, 4.4, 5.6, { mat: 'ruin', h: 3 }); b.box('ped2', 9.5, -95, 4.4, 4.4, 5.6, { mat: 'ruin', h: 3 }); b.box('ped3', 0, -106, 4.4, 4.4, 6, { mat: 'ruin', h: 3.4 });
  b.sw('b1', -9.5, -95, 'crystal', { label: 'Ring the bell' }); b.sw('b2', 9.5, -95, 'crystal', { label: 'Ring the bell' }); b.sw('b3', 0, -106, 'crystal', { label: 'Ring the bell' });
  b.puzzle({ id: 'frost-bells', type: 'timed', window: 15, inputs: ['b1', 'b2', 'b3'], open: { drop: ['doorB'] }, focus: { x: 0, y: 5, z: -112 }, objective: 'Climb to the high shrine' });
  b.barrier('doorB', 0, -109.7, 28, 3.2, { active: true });
  b.on(0, -89, 5, { objective: 'Ring all three bells before the first fades', say: [{ who: 'ILEN', text: 'A chord, not a tune. All three, close together. Your bolts will reach.' }] });
  b.hazard({ type: 'laser', x: 0, z: -97, y: 3.75, len: 6.5, arms: 2, speed: 0.7 });
  for (const [x, z] of [[-12.5, -87.5], [12.5, -87.5], [-12.5, -108], [12.5, -108]]) b.prop('column', x, z);

  // --- The climb
  b.box('climb1', 0, -114.5, 4.6, 4.6, 4.2, { mat: 'tile', h: 1.4 });
  b.box('climb2', -4, -121.5, 5, 5, 5.4, { mat: 'tile', h: 0.9, motion: { type: 'sin', x: 8, period: 6 } });
  b.box('climb3', 0, -129, 5, 5, 6.8, { mat: 'tile', h: 1.4 }); b.box('climb4', 4.5, -135, 4.6, 4.6, 8.2, { mat: 'tile', h: 1.4 });
  b.trail(0, -114.5, 0, -129, 4, { y0: 4.2, y1: 6.8, hop: 1 }); b.frag(4.5, -135);

  // --- High shrine
  const C = b.island('shrine', 0, -152, 15, 9, { seed: 8.8, amp: 0.08 });
  b.lane([[3, -139], [0, -152], [0, -166]], 3); b.clear(0, -152, 8); b.checkpoint(2, -140.5);
  b.arena({ id: 'frost-shrine', x: 0, z: -152, r: 8, waves: [[{ type: 'bulwark', x: 0, z: -160 }], [{ type: 'bulwark', x: -6, z: -158 }, { type: 'lobber', x: 8, z: -158 }, { type: 'revenant', x: 0, z: -161 }]],
    open: { raise: ['arc2'] }, objective: 'Face the Winter Choir', say: [{ who: 'KAEL', text: 'That was not wind. That was a chord.' }] });
  b.on(1, -144, 5, { objective: 'Hold the high shrine' });
  b.box('hid', 20.5, -152, 5, 5, 11, { mat: 'tile', h: 1.8 }); b.upgrade('hearth', 20.5, -152); b.trail(13, -152, 18, -152, 3, { y0: 9.4, y1: 10.8, hop: 1.2 });
  b.echo(-9.5, -147, 'Novice’s echo', 'They put me at the end of the row, by the door, so I could leave if I was frightened. I was frightened. It was a very good row.');
  b.box('arc2', 0, -174, 5, 17, 9, { mat: 'bridge', h: 0.6, active: false }); b.checkpoint(0, -162.5);

  b.cyl('nave', 0, -205, 24, 9, { mat: 'marble', h: 6 });
  b.barrier('gateBoss', 0, -181.4, 7, 9); b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'iskarn', x: 0, z: -205, y: 9, yaw: 0, trigger: 20.5, objective: 'Break the three ice hearts' };

  for (const [isl, n] of [[A, 7], [B, 5], [C, 6]]) { b.scatter(isl, 'tree', n, { band: [0.62, 0.86], gap: 2.6, pad: 1 }); b.scatter(isl, 'crystal', 7, { ghost: true, band: [0.5, 0.92] }); b.scatter(isl, 'rock', 14, { ghost: true, band: [0.4, 0.95] }); }
  return b;
}
