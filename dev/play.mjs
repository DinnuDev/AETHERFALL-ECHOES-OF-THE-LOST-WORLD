// Development helper: node dev/play.mjs script.json  — opens the game, runs steps in page context, saves pictures
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const o = JSON.parse(fs.readFileSync(process.argv[2])), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 720 }, hasTouch: !!o.touch, isMobile: !!o.touch, deviceScaleFactor: 1 }), p = await c.newPage();
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('PAGEERROR', e.stack.slice(0, 600)));
await p.addInitScript(`localStorage.x=1`); await p.goto(o.url || 'http://localhost:5199/?debug'); const t0 = Date.now();
await p.waitForFunction(() => window.aetherfall?.state.current === 'menu', null, { timeout: 180000 }); console.log('menu after', Date.now() - t0, 'ms');
for (const s of o.steps) { if (s.eval) { const r = await p.evaluate(s.eval); if (r !== undefined && r !== null) console.log(JSON.stringify(r)); } if (s.wait) await p.waitForTimeout(s.wait); if (s.shot) await p.screenshot({ path: s.shot, timeout: 120000 }); }
await b.close();
