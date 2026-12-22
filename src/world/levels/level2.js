import { LevelBuilder } from '../LevelBuilder.js';

/** THE HOLLOW MACHINE — timing, moving ground, and a furnace that charges. */
export default function build() {
  const b = new LevelBuilder({
    id: 'machine', index: 2, name: 'The Hollow Machine', subtitle: 'Level Three', theme: 'machine', seed: 23, killY: -24,
    objective: 'Descend into the works',
    intro: [
      { who: 'KAEL', text: 'No dust. A thousand years and no dust. Who has been sweeping?' },
      { who: 'ILEN', text: 'It sweeps itself. It keeps the lamps lit. It was told someone would be back.' },
    ],
    outro: [
      { who: 'KAEL', text: 'The intake logs. They are not measuring ore, Ilen. They are names.' },
      { who: 'ILEN', text: 'The land was falling. We had nothing left to burn that would hold it. So we asked who was willing.' },
      { who: 'KAEL', text: 'How many?' },
      { who: 'ILEN', text: 'More than the ledger holds. Follow the cold air up, to the Choir. They kept count by singing.' },
    ],
  });
  const plate = (id, x, z, w, d, y, o) => b.box(id, x, z, w, d, y, { mat: 'metal', h: 1.6, ...o });

  // --- Intake gantry and the three presses
  plate('intake', 0, 0, 20, 18, 0);
  b.checkpoint(0, 5);
  b.prop('boiler', -7.5, 4.5); b.prop('boiler', 7.5, 5.5); b.prop('pylon', -8, -6); b.prop('pylon', 8, -6);
  b.trail(0, 1, 0, -7, 4);
  plate('press-walk', 0, -24, 7, 30, 0);
  b.crusher(0, -15, 7, 4, 0, { period: 3.2, phase: 0 }); b.crusher(0, -23, 7, 4, 0, { period: 3.2, phase: 0.35 }); b.crusher(0, -31, 7, 4, 0, { period: 2.8, phase: 0.6 });
  b.frag(0, -19); b.frag(0, -27); b.frag(0, -35);
  b.on(0, -8, 5, { objective: 'Pass the presses', say: [{ who: 'ILEN', text: 'Watch their rhythm. The Machine is never cruel. It is only punctual.' }] });

  // --- First hall: watchers join the pack
  plate('hall1', 0, -49, 22, 20, 0);
  b.checkpoint(0, -41.5);
  b.barrier('g0', 0, -39.6, 8, 0); b.barrier('g1', 0, -58.6, 12, 0, { active: true });
  b.arena({ id: 'machine-hall', x: 0, z: -49, r: 6.5, barriers: ['g0', 'g1'], gate: ['g1'],
    waves: [[{ type: 'sentry', x: -7, z: -55 }, { type: 'skitter', x: 5, z: -54 }], [{ type: 'sentry', x: 7, z: -55 }, { type: 'sentry', x: -7, z: -54 }, { type: 'skitter', x: 0, z: -55 }]],
    open: { drop: ['g0', 'g1'] }, objective: 'Ride the cargo lifts' });
  b.on(0, -43, 4, { objective: 'Clear the sorting hall', hint: 'Deflect', key: 'deflect' });
  b.prop('pylon', -10, -57.6); b.prop('pylon', 10, -57.6); b.prop('boiler', -9, -42, { s: 0.8 }); b.prop('boiler', 9, -42, { s: 0.8 });
  b.echo(8.6, -48, 'Foreman’s echo', 'Shift report. Intake: four hundred and six. Refusals: none. I have asked to be moved off this line. They said there is only one line now.');

  // --- Cargo lifts over the drop
  b.box('lift1', -6, -64.5, 5, 5, 0, { mat: 'metal', h: 0.8, motion: { type: 'sin', x: 12, period: 6 } });
  b.box('lift2', 0, -72, 5, 5, 1.2, { mat: 'metal', h: 0.8, motion: { type: 'sin', z: -10, period: 6.5, phase: 0.5 } });
  b.box('lift3', 0, -89, 5, 5, 1.2, { mat: 'metal', h: 0.8, motion: { type: 'sin', y: 5.2, period: 5.5 } });
  b.trail(0, -61, 0, -86, 6, { y0: 1.4, y1: 2.4 });

  // --- Relay chamber: three conduits, each wired to its neighbour
  plate('relay', 0, -104, 24, 22, 6);
  b.checkpoint(0, -95.5);
  b.sw('c0', -7, -106, 'conduit', { label: 'Throw the relay' }); b.sw('c1', 0, -110.5, 'conduit', { label: 'Throw the relay' }); b.sw('c2', 7, -106, 'conduit', { label: 'Throw the relay' });
  b.puzzle({ id: 'machine-relay', type: 'lights', inputs: ['c0', 'c1', 'c2'], wires: [[0, 1], [1], [1, 2]], open: { drop: ['doorRelay'], start: ['gearA', 'gearB', 'gearC'] }, focus: { x: 0, y: 8, z: -116 }, objective: 'Cross the great gears', say: [{ who: 'ILEN', text: 'There. Hear it turning over? It has missed having something to do.' }] });
  b.hazard({ type: 'laser', x: 0, z: -102, y: 6.55, len: 9.5, arms: 2, speed: 0.75 });
  b.barrier('doorRelay', 0, -114.6, 24, 6, { active: true });
  b.on(0, -97, 5, { objective: 'Light all three relays', say: [{ who: 'ILEN', text: 'Each relay is wired to the one in the middle. Think before you throw.' }] });
  b.prop('pylon', -11, -114); b.prop('pylon', 11, -114); b.prop('boiler', -10, -96); b.prop('boiler', 10, -96);
  b.echo(-9.6, -101, 'Engineer’s echo', 'It works. God help us, it works beautifully. One willing person holds up a district for eleven years. I checked the figures by hand. I wanted so badly to be wrong.');

  // --- Great gears
  const spin = (speed) => ({ type: 'spin', speed });
  b.cyl('gearA', 0, -123, 6.5, 6, { mat: 'gear', h: 1.2, motion: spin(0.5), frozen: true });
  b.cyl('gearB', 10.5, -134, 6, 7.4, { mat: 'gear', h: 1.2, motion: spin(-0.6), frozen: true });
  b.cyl('gearC', 1, -145.5, 6.5, 8.8, { mat: 'gear', h: 1.2, motion: spin(0.55), frozen: true });
  b.hazard({ type: 'laser', x: 10.5, z: -134, y: 7.95, len: 5.8, arms: 2, speed: 1.0 }); b.hazard({ type: 'laser', x: 1, z: -145.5, y: 9.35, len: 6.2, arms: 3, speed: -0.8 });
  b.frag(0, -123); b.frag(13.5, -134); b.frag(-2, -145.5); b.trail(3.5, -126.5, 7.5, -130.5, 3, { y0: 6.5, y1: 7.4, hop: 1.2 });
  b.box('side1', 21.5, -137, 4, 4, 8.6, { mat: 'metal' }); b.box('side2', 28, -143, 5, 5, 10.8, { mat: 'metal' });
  b.upgrade('capacitor', 28, -143); b.trail(17.5, -135.5, 21.5, -137, 2, { y0: 8.4, y1: 8.6, hop: 1 });

  // --- Second hall: shield-bearers
  plate('hall2', 0, -166, 26, 22, 9);
  b.checkpoint(0, -157.5);
  b.barrier('h0', 0, -155.4, 12, 9); b.barrier('h1', 0, -176.6, 12, 9, { active: true });
  b.arena({ id: 'machine-bulwark', x: 0, z: -166, r: 6.5, barriers: ['h0', 'h1'], gate: ['h1'],
    waves: [[{ type: 'bulwark', x: 0, z: -173 }], [{ type: 'bulwark', x: -7, z: -172 }, { type: 'sentry', x: 8, z: -173 }, { type: 'skitter', x: 5, z: -160 }]],
    open: { drop: ['h0', 'h1'] }, objective: 'Read the glyph wall' });
  b.on(0, -160, 4.5, { objective: 'Break the shield-bearers', say: [{ who: 'ILEN', text: 'Its shield faces you. Its furnace does not. Let it charge, then go round.' }] });
  for (const [x, z] of [[-12, -157], [12, -157], [-12, -175.5], [12, -175.5]]) b.prop('pylon', x, z);

  // --- Glyph lift: play back the order on the wall
  plate('glyphs', 0, -190, 20, 20, 9); plate('link', 0, -178.6, 7, 4, 9);
  b.checkpoint(0, -182.5);
  [['s0', -6, -188], ['s1', -2.2, -193], ['s2', 2.2, -193], ['s3', 6, -188]].forEach(([id, x, z], i) => b.sw(id, x, z, 'glyph', { glyph: i, label: 'Press the glyph' }));
  b.puzzle({ id: 'machine-glyphs', type: 'sequence', inputs: ['s0', 's1', 's2', 's3'], order: ['s2', 's0', 's3', 's1'], open: { start: ['lift'], drop: ['doorLift'] }, focus: { x: 0, y: 10, z: -204 }, objective: 'Ride the lift to the foundry', say: [{ who: 'KAEL', text: 'Furnace noise. Close. And it just changed pitch.' }] });
  b.props.push({ type: 'glyphwall', x: 0, y: 9, z: -199.2, yaw: 0, s: 1, puzzle: 'machine-glyphs' });
  b.on(0, -183, 5, { objective: 'Repeat the order the wall is showing', say: [{ who: 'ILEN', text: 'The wall is still teaching the evening shift. Copy it.' }] });
  b.box('lift', 7.4, -203, 5.6, 6, 9, { mat: 'metal', h: 0.8, liftTo: 8, liftSpeed: 2.6 });
  b.barrier('doorLift', 7.4, -199.8, 5.6, 9, { active: true });
  b.echo(-8, -196, 'Last clerk’s echo', 'I have entered my own name. The column was already ruled for it. Whoever drew up this ledger knew exactly how many lines we would need.');

  // --- Foundry floor
  plate('foundryWalk', 7.4, -212, 6, 12.4, 17);
  b.cyl('foundry', 7.4, -241, 24, 17, { mat: 'foundry', h: 5 });
  b.checkpoint(7.4, -209);
  b.barrier('gateBoss', 7.4, -217, 7, 17);
  b.bossBarriers = ['gateBoss'];
  b.boss = { kind: 'karrion', x: 7.4, z: -241, y: 17, yaw: 0, trigger: 20, objective: 'Open a vent. Bait its charge through the cold.' };
  return b;
}
