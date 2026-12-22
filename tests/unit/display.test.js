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
  it('held upright on a touch screen, fingers land where the turned game expects them', () => {
    const d = make({ mode: 'orientation: portrait' }); d.win.innerWidth = 390; expect(d.turned).toBe(true); expect(d.at({ clientX: 390, clientY: 0 })).toEqual({ x: 0, y: 0 }); expect(d.at({ clientX: 0, clientY: 844 })).toEqual({ x: 844, y: 390 });
    const flat = make(); expect(flat.at({ clientX: 5, clientY: 9 })).toEqual({ x: 5, y: 9 });
  });
  it('asks the device to stay landscape with full screen, and shrugs off a no', async () => { const d = make(), asked = []; d.win.screen = { orientation: { lock: async (o) => { asked.push(o); throw new Error('no'); } } }; expect(await d.enter()).toBe(true); expect(asked).toEqual(['landscape']); });
});
