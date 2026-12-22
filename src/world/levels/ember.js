import { LevelBuilder } from '../LevelBuilder.js';

/** THE EMBER WASTES — dusk over dead gardens, relays in a ring, and something under the sand. */
export default function build() {
  const b = new LevelBuilder({
    id: 'ember', index: 4, name: 'The Ember Wastes', subtitle: 'Level Five', theme: 'ember', seed: 89, killY: -26,
    objective: 'Cross the dry gardens',
    intro: [
      { who: 'KAEL', text: 'Warm sand. It is the first thing here that has felt like home.' },
      { who: 'ILEN', text: 'We burned this country first. It volunteered. Walk softly, Kael, and never in a straight line.' },
    ],
    outro: [
      { who: 'KAEL', text: 'Five cores. The whole sky is humming.' },
      { who: 'ILEN', text: 'It is remembering the tune. One left. He will have felt every one of them.' },
      { who: 'KAEL', text: 'Who is he, Ilen?' },
      { who: 'ILEN', text: 'The last one we asked. He said no.' },
    ],
  });

  // --- Camp
  const A = b.island('camp', 0, 0, 16, 0, { seed: 4.7, amp: 0.13 });
  b.lane([[0, 11], [0, 0], [1, -15]], 2.6); b.checkpoint(0, 10); b.arch(0.5, -8, { s: 1.2 });
  b.prop('brokenColumn', -7, -7); b.prop('column', 8, -7.5); b.prop('statue', -10.5, 3, { yaw: 1.7 }); b.wall(9.5, 3, 5, 2, { yaw: -0.8 });
  b.trail(0, 5, 0.5, -6, 4);
  b.echo(-8, -1.5, 'Water-carrier’s echo', 'Nine jars up, nine jars back. On the last day I poured them all out at the roots of one tree. It was the only honest thing I did that year.');
  b.box('stone1', 1, -20.5, 4.6, 4.6, 0.8, { mat: 'tile', h: 1.5 }); b.frag(1, -20.5);
  const B = b.island('mesa', 3, -33, 10, 1.4, { seed: 1.9, amp: 0.1 }); b.lane([[1, -24], [3, -33], [1, -42]], 2.4); b.trail(2.5, -28, 2, -39, 4);

  // --- Sundial: four relays, each wired to the next
  const C = b.island('sundial', 0, -58, 15, 2, { seed: 7.7, amp: 0.08 });
  b.lane([[0, -44], [0, -58], [0, -72]], 3); b.clear(0, -58, 9); b.checkpoint(0, -46.5);
  [['r0', -6.5, -55], ['r1', -4, -64], ['r2', 4, -64], ['r3', 6.5, -55]].forEach(([id, x, z]) => b.sw(id, x, z, 'conduit', { label: 'Turn the dial' }));
  b.puzzle({ id: 'ember-dial', type: 'lights', inputs: ['r0', 'r1', 'r2', 'r3'], wires: [[0, 1], [1, 2], [2, 3], [3, 0]], open: { raise: ['arc'] }, focus: { x: 0, y: 3, z: -78 }, objective: 'Outrun the falling embers', say: [{ who: 'ILEN', text: 'Noon again. For the first time in a very long while.' }] });
  b.on(0, -49, 5, { objective: 'Light all four dials', say: [{ who: 'ILEN', text: 'Each dial also turns the one after it. Two of them are enough, if they are the right two.' }], hint: 'Interact', key: 'interact' });
  b.box('arc', 0, -79.5, 4.6, 15.5, 2, { mat: 'bridge', h: 0.6, active: false });

  // --- Ember causeway
  b.box('cause', 0, -97.5, 9, 22, 2, { mat: 'ruin', h: 2 }); b.checkpoint(0, -88.5);
  b.hazard({ type: 'strikes', x: 0, z: -98, hx: 6, hz: 10, y: 2, period: 1.5 }); b.trail(0, -91, 0, -106, 5);
  b.prop('brokenColumn', -3.4, -94); b.prop('brokenColumn', 3.4, -101);

  // --- Caravan
  const D = b.island('caravan', 0, -124, 16, 2.4, { seed: 9.3, amp: 0.08 });
  b.lane([[0, -109], [0, -124], [0, -139]], 3); b.clear(0, -124, 9); b.checkpoint(0, -111.5);
  b.arena({ id: 'ember-caravan', x: 0, z: -124, r: 8.5, waves: [[{ type: 'lobber', x: -8, z: -130 }, { type: 'lobber', x: 8, z: -130 }, { type: 'skitter', x: 0, z: -131 }], [{ type: 'bulwark', x: 0, z: -133 }, { type: 'skitter', x: -7, z: -126 }, { type: 'skitter', x: 7, z: -126 }], [{ type: 'revenant', x: -5, z: -132 }, { type: 'sentry', x: 8, z: -128 }, { type: 'lobber', x: 0, z: -134 }]],
    open: { updrafts: ['up1'] }, objective: 'Ride the hot wind' });
  b.on(0, -114, 5, { objective: 'Break the ambush' });
  b.prop('pod', -11, -122, { yaw: 0.5 });
  b.echo(10.5, -121, 'Caravaner’s echo', 'We buried the bells so the maw would stop following us. It followed anyway. It had been listening to our feet the whole time.');
  b.updraft('up1', 0, -145, 2.5, -4, 14.8, { active: false, speed: 13 }); b.frag(0, -145, 7); b.frag(0, -145, 11);
  b.box('ledge', 0, -154, 13, 9.4, 13, { mat: 'tile', h: 2 }); b.checkpoint(0, -153);

  // --- Glass stair
  b.box('glass', 0, -162.5, 4.6, 4.6, 13.4, { mat: 'crumble', h: 0.7, crumble: 1 }); b.frag(0, -162.5, 14.6);
  const E = b.island('spire', 0, -177, 10, 13, { seed: 3.1, amp: 0.08 }); b.lane([[0, -168], [0, -177], [0, -186]], 2.6); b.checkpoint(0, -177);
  b.on(0, -154, 5, { hint: 'Dash', key: 'dash' });
  b.box('hid', 15.5, -177, 5, 5, 15, { mat: 'tile', h: 1.8 }); b.upgrade('stride', 15.5, -177); b.trail(9, -177, 13, -177, 3, { y0: 13.4, y1: 14.8, hop: 1 });
  b.on(0, -174, 4, { objective: 'Enter the pit', say: [{ who: 'ILEN', text: 'Tharn hears weight. When the ring closes, be somewhere else. It cannot turn once it leaps.' }] });
  b.box('walk', 0, -189, 6, 7, 13, { mat: 'ruin', h: 1.6 });
  b.cyl('pit', 0, -215, 24, 13, { mat: 'ground', h: 6 });
  b.barrier('gateBoss', 0, -191.4, 7, 13); b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'tharn', x: 0, z: -215, y: 13, yaw: 0, trigger: 20.5, objective: 'Keep moving. Make it miss.' };

  for (const [isl, n] of [[A, 5], [B, 2], [C, 4], [D, 5], [E, 2]]) { b.scatter(isl, 'tree', n, { band: [0.64, 0.86], gap: 2.6, pad: 1 }); b.scatter(isl, 'crystal', 4, { ghost: true, band: [0.55, 0.92] }); b.scatter(isl, 'rock', 14, { ghost: true, band: [0.35, 0.95] }); b.scatter(isl, 'fern', n * 3, { ghost: true, band: [0.3, 0.92] }); }
  return b;
}
