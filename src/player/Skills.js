/**
 * Permanent upgrades bought with fragments. `costs` holds one price per rank,
 * and `stats` below is the only place that turns ranks and relics into numbers.
 */
export const SKILLS = [
  { id: 'vigor', group: 'Body', name: 'Vitality', text: '+15 maximum health', costs: [25, 40, 60, 85, 115] },
  { id: 'guard', group: 'Body', name: 'Plating', text: 'Take 7% less damage', costs: [30, 50, 75, 105] },
  { id: 'mend', group: 'Body', name: 'Mending', text: 'Health orbs heal 25% more', costs: [25, 45, 70] },
  { id: 'wind', group: 'Body', name: 'Second wind', text: 'Survive one fatal blow per checkpoint', costs: [140] },
  { id: 'edge', group: 'Blade', name: 'Keen edge', text: '+12% blade damage', costs: [25, 40, 60, 85, 115] },
  { id: 'breaker', group: 'Blade', name: 'Shellbreaker', text: '+50% damage to a guarded boss', costs: [35, 60, 90] },
  { id: 'focus', group: 'Reactor', name: 'Focus', text: '+15% bolt damage', costs: [25, 45, 70, 100] },
  { id: 'flow', group: 'Reactor', name: 'Flow', text: 'Energy returns 20% faster', costs: [25, 45, 70, 100] },
  { id: 'swift', group: 'Reactor', name: 'Swiftness', text: 'Dash again 12% sooner', costs: [30, 55, 85] },
];
/** Relics: one hidden in every level. */
export const RELICS = {
  vital: ['Vital lattice', 'Your health runs deeper'], lens: ['Archivist’s lens', 'Bolts hit harder and cost less'], capacitor: ['Aether capacitor', 'You carry more energy'],
  hearth: ['Choir hearth', 'Low health slowly recovers'], stride: ['Dune stride', 'Dashing costs no energy'], resonance: ['Blade resonance', 'Your blade and bolts hit harder'],
};
const byId = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const rank = (skills, id) => skills?.[id] || 0;
/** Price of the next rank, or null once it is complete. */
export const price = (skills, id) => byId[id].costs[rank(skills, id)] ?? null;
/** Buy one rank. Returns the new purse and ranks, or null if it cannot be afforded. */
export function buy(bank, skills, id) { const c = price(skills, id); return c === null || bank < c ? null : { bank: bank - c, skills: { ...skills, [id]: rank(skills, id) + 1 } }; }
export const cleanSkills = (s) => Object.fromEntries(SKILLS.map((k) => [k.id, Math.min(k.costs.length, Math.max(0, Math.floor(Number(s?.[k.id]) || 0)))]).filter(([, n]) => n));

export function stats(relics = {}, skills = {}) {
  const n = (id) => rank(skills, id), all = relics.resonance ? 1.25 : 1;
  return {
    maxHp: 100 + (relics.vital ? 30 : 0) + 15 * n('vigor'), armor: 1 - 0.07 * n('guard'), mend: 1 + 0.25 * n('mend'), winds: n('wind'), hearth: !!relics.hearth,
    power: all * (1 + 0.12 * n('edge')), breaker: 1 + 0.5 * n('breaker'),
    maxEnergy: 100 + (relics.capacitor ? 30 : 0), boltPower: all * (relics.lens ? 1.3 : 1) * (1 + 0.15 * n('focus')), boltCost: relics.lens ? 8 : 12, regen: 15 * (1 + 0.2 * n('flow')),
    dashEvery: 0.75 * (1 - 0.12 * n('swift')), dashCost: relics.stride ? 0 : 10,
  };
}
