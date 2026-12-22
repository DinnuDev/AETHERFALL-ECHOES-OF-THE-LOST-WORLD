import { describe, it, expect } from 'vitest';
import { Display } from '../../src/ui/Display.js';

const make = ({ ua = 'Android', points = 5, standalone, mode, full = true, refuse } = {}) => {
  const doc = { addEventListener() {}, fullscreenEnabled: full, fullscreenElement: null, documentElement: {}, exitFullscreen: async () => { doc.fullscreenElement = null; } };
  if (full) doc.documentElement.requestFullscreen = async () => { if (refuse) throw new Error('no'); doc.fullscreenElement = doc.documentElement; };
  return new Display(doc, { userAgent: ua, maxTouchPoints: points, standalone }, { matchMedia: (q) => ({ matches: !!mode && q.includes(mode) }) });
};
describe('full screen on every device', () => {
  it('goes in and out where the browser allows it', async () => { const d = make(); expect(await d.enter()).toBe(true); expect(d.active).toBe(true); await d.toggle(); expect(d.active).toBe(false); });
  it('a refusal, or an iPhone with no full screen, never breaks the game', async () => { expect(await make({ refuse: true }).enter()).toBe(false); const i = make({ ua: 'iPhone', full: false }); expect(i.possible).toBe(false); expect(await i.enter()).toBe(false); });
  it('recognises iPhones, iPads that claim to be Macs, and real Macs', () => { expect(make({ ua: 'iPhone' }).apple).toBe(true); expect(make({ ua: 'Macintosh', points: 5 }).apple).toBe(true); expect(make({ ua: 'Macintosh', points: 0 }).apple).toBe(false); });
  it('knows when it is already installed', () => { expect(make({ standalone: true }).installed).toBe(true); expect(make({ mode: 'fullscreen' }).installed).toBe(true); expect(make().installed).toBe(false); });
});
