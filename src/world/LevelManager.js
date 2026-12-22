/** Which levels exist, how they load, and what finishing one unlocks. */
export const LEVELS = [
  { id: 'garden', name: 'The Forgotten Garden', numeral: 'I', blurb: 'Islands that remember being tended.', load: () => import('./levels/level1.js') },
  { id: 'machine', name: 'The Hollow Machine', numeral: 'II', blurb: 'A foundry still keeping its hours.', load: () => import('./levels/level2.js') },
  { id: 'throne', name: 'The Shattered Throne', numeral: 'III', blurb: 'Where the last one asked still sits.', load: () => import('./levels/level3.js') },
];

export const levelIndex = (id) => LEVELS.findIndex((l) => l.id === id);
export async function loadLevel(id) { return (await LEVELS[levelIndex(id)].load()).default(); }

/** Pure progression rule: completing level n unlocks n+1. */
export function completeLevel(progress, id, fragments = 0) {
  const i = levelIndex(id), next = LEVELS[i + 1];
  const completed = [...new Set([...progress.completed, id])];
  const unlocked = [...new Set([...progress.unlocked, id, ...(next ? [next.id] : [])])];
  const best = { ...progress.best, [id]: Math.max(progress.best?.[id] || 0, fragments) };
  return { ...progress, completed, unlocked, best, run: null, next: next?.id || null };
}
