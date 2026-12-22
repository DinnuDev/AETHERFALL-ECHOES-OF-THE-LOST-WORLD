// node dev/shot.mjs out.png url [w h]  — development helper: open a page, wait for title "ok", save a picture
import { chromium } from '@playwright/test';
const [out, url, w = 1200, h = 675] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log(m.type(), m.text().slice(0, 400))); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(url); await p.waitForFunction(() => document.title === 'ok', null, { timeout: 90000 });
await p.screenshot({ path: out }); await b.close();
