/** Which levels exist, how they load, and what finishing one unlocks. */
export const LEVELS = [
  { id: 'garden', name: 'The Forgotten Garden', numeral: 'I', blurb: 'Islands that remember being tended.', load: () => import('./levels/level1.js') },
  { id: 'archive', name: 'The Drowned Archive', numeral: 'II', blurb: 'Shelves that drift under a borrowed sea.', load: () => import('./levels/archive.js') },
  { id: 'machine', name: 'The Hollow Machine', numeral: 'III', blurb: 'A foundry still keeping its hours.', load: () => import('./levels/level2.js') },
  { id: 'frost', name: 'The Frozen Choir', numeral: 'IV', blurb: 'Forty-one voices, one breath.', load: () => import('./levels/frost.js') },
  { id: 'ember', name: 'The Ember Wastes', numeral: 'V', blurb: 'Something under the sand is listening.', load: () => import('./levels/ember.js') },
  { id: 'throne', name: 'The Shattered Throne', numeral: 'VI', blurb: 'Where the last one asked still sits.', load: () => import('./levels/level3.js') },
];

export const levelIndex = (id) => LEVELS.findIndex((l) => l.id === id);
export async function loadLevel(id) { return (await LEVELS[levelIndex(id)].load()).default(); }

/** Pure progression rule: completing level n unlocks n+1. */
export function completeLevel(progress, id, fragments = 0, stars = 1) {
  const i = levelIndex(id), next = LEVELS[i + 1];
  const completed = [...new Set([...progress.completed, id])];
  const unlocked = [...new Set([...progress.unlocked, id, ...(next ? [next.id] : [])])];
  const best = { ...progress.best, [id]: Math.max(progress.best?.[id] || 0, fragments) };
  const seals = { ...progress.stars, [id]: Math.max(progress.stars?.[id] || 0, stars) };
  return { ...progress, stars: seals, completed, unlocked, best, run: null, next: next?.id || null };
}
